import type {
  AppSettings,
  CustomerRecord,
  MonthlyArchiveRecord,
} from '../types/billing';
import { computeDashboardSummary, isTopUpOnlyRecord } from './billing';

export const DEFAULT_EXPIRY_DAY = 9;

export const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface BillingCycleWindow {
  id: string;
  label: string;
  year: number;
  monthIndex: number; // 0..11 of expiry month
  startDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  expiryDay: number;
  daysLeft: number;
  isDueToday: boolean;
  isDueSoon: boolean; // <= 3 days left
}

export function normalizeExpiryDay(day?: number): number {
  const n = Math.round(Number(day));
  if (!Number.isFinite(n) || n < 1) return DEFAULT_EXPIRY_DAY;
  if (n > 28) return 28;
  return n;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  const safeDate = new Date(year, monthIndex, day);
  return `${safeDate.getFullYear()}-${pad2(safeDate.getMonth() + 1)}-${pad2(safeDate.getDate())}`;
}

export function formatShortDate(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  return `${day} ${MONTH_SHORT_NAMES[monthIdx] ?? ''} ${year}`;
}

export function formatDayMonth(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  return `${day} ${MONTH_SHORT_NAMES[monthIdx] ?? ''}`;
}

export function getOrdinalDay(day: number): string {
  const d = normalizeExpiryDay(day);
  if (d === 1 || d === 21) return `${d}st`;
  if (d === 2 || d === 22) return `${d}nd`;
  if (d === 3 || d === 23) return `${d}rd`;
  return `${d}th`;
}

/**
 * Computes the active monthly billing cycle ending on `expiryDay` (default: 9th of every month).
 * Example with expiryDay = 9:
 * - Dec 5, 2026  => 10 Nov 2026 -> 9 Dec 2026 ("Dec 2026", 4 days left)
 * - Dec 9, 2026  => 10 Nov 2026 -> 9 Dec 2026 ("Dec 2026", 0 days left, due today)
 * - Dec 10, 2026 => 10 Dec 2026 -> 9 Jan 2027 ("Jan 2027", 30 days left)
 */
export function getBillingCycleWindow(
  referenceDate: Date = new Date(),
  expiryDayInput?: number
): BillingCycleWindow {
  const expiryDay = normalizeExpiryDay(expiryDayInput);
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  let expiryYear = today.getFullYear();
  let expiryMonth = today.getMonth();

  if (today.getDate() > expiryDay) {
    expiryMonth += 1;
    if (expiryMonth > 11) {
      expiryMonth = 0;
      expiryYear += 1;
    }
  }

  const expiryDateObj = new Date(expiryYear, expiryMonth, expiryDay);
  const prevMonthObj = new Date(expiryYear, expiryMonth - 1, expiryDay + 1);

  const startDate = toIsoDate(
    prevMonthObj.getFullYear(),
    prevMonthObj.getMonth(),
    prevMonthObj.getDate()
  );
  const expiryDate = toIsoDate(expiryYear, expiryMonth, expiryDay);

  const msPerDay = 24 * 60 * 60 * 1000;
  const daysLeft = Math.max(
    0,
    Math.round((expiryDateObj.getTime() - today.getTime()) / msPerDay)
  );

  return {
    id: `cycle-${expiryYear}-${pad2(expiryMonth + 1)}-${pad2(expiryDay)}`,
    label: `${MONTH_SHORT_NAMES[expiryMonth]} ${expiryYear}`,
    year: expiryYear,
    monthIndex: expiryMonth,
    startDate,
    expiryDate,
    expiryDay,
    daysLeft,
    isDueToday: daysLeft === 0,
    isDueSoon: daysLeft <= 3,
  };
}

export function createMonthlyArchive(params: {
  cycle: BillingCycleWindow;
  settings: AppSettings;
  customers: CustomerRecord[];
  closedBy: string;
  closedAt?: string;
  archiveIdSuffix?: string;
}): MonthlyArchiveRecord {
  const summary = computeDashboardSummary(params.customers, params.settings);
  const snapshotCustomers: CustomerRecord[] = params.customers.map((c) => ({
    ...c,
  }));
  const suffix = params.archiveIdSuffix ? `-${params.archiveIdSuffix}` : '';

  return {
    id: `${params.cycle.id}${suffix}`,
    label: params.cycle.label,
    year: params.cycle.year,
    monthIndex: params.cycle.monthIndex,
    startDate: params.cycle.startDate,
    expiryDate: params.cycle.expiryDate,
    closedAt: params.closedAt ?? new Date().toISOString(),
    closedBy: params.closedBy.trim() || 'Owner',
    mode: params.settings.mode,
    openingBalance: summary.panel.openingBalance,
    closingBalance: summary.panel.currentBalance,
    summary,
    customers: snapshotCustomers,
  };
}

export interface NextMonthOptions {
  carryForwardCustomers: boolean;
  carryForwardPending: boolean;
}

/**
 * Prepares the active customer rows for the new billing cycle while keeping archived data untouched.
 * Top-Up-only ledger rows are cleared because they belong to the closed month's panel calculation.
 */
export function prepareNextMonthCustomers(
  prevCustomers: CustomerRecord[],
  options: NextMonthOptions,
  actorName: string,
  nowIso: string = new Date().toISOString()
): CustomerRecord[] {
  if (!options.carryForwardCustomers) {
    return [];
  }

  return prevCustomers
    .filter((c) => !isTopUpOnlyRecord(c))
    .map((c) => ({
      ...c,
      paid: 0,
      pending: options.carryForwardPending ? c.pending : 0,
      method: '',
      topUp: 0,
      type: c.type === 'Free' ? 'Free' : 'Regular',
      dateTime: '',
      lastModifiedBy: actorName,
      lastModifiedAt: nowIso,
    }));
}

export interface CalendarMonthCell {
  monthIndex: number;
  shortName: string;
  year: number;
  expiryDate: string;
  status: 'closed' | 'current' | 'empty';
  archives: MonthlyArchiveRecord[];
  primaryArchive?: MonthlyArchiveRecord;
}

export function getCalendarYearGrid(
  archives: MonthlyArchiveRecord[],
  year: number,
  currentCycle: BillingCycleWindow
): CalendarMonthCell[] {
  const expiryDay = normalizeExpiryDay(currentCycle.expiryDay);

  return MONTH_SHORT_NAMES.map((shortName, monthIndex) => {
    const matching = archives
      .filter((a) => a.year === year && a.monthIndex === monthIndex)
      .sort((a, b) => b.closedAt.localeCompare(a.closedAt));

    const isCurrent =
      currentCycle.year === year && currentCycle.monthIndex === monthIndex;

    const status: CalendarMonthCell['status'] =
      matching.length > 0 ? 'closed' : isCurrent ? 'current' : 'empty';

    return {
      monthIndex,
      shortName,
      year,
      expiryDate: toIsoDate(year, monthIndex, expiryDay),
      status,
      archives: matching,
      primaryArchive: matching[0],
    };
  });
}

export function getAvailableArchiveYears(
  archives: MonthlyArchiveRecord[],
  currentYear: number
): number[] {
  const years = new Set<number>([currentYear]);
  for (const a of archives) {
    if (Number.isFinite(a.year)) years.add(a.year);
  }
  return Array.from(years).sort((a, b) => b - a);
}

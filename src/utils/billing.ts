import type {
  AppSettings,
  CustomerFilterState,
  CustomerRecord,
  CustomerType,
  DashboardSummary,
  PackageConfig,
  PartnerSummary,
  PaymentMethod,
} from '../types/billing';
import { CUSTOMER_TYPES, PAYMENT_METHODS } from './defaults';

export function formatPKR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs ${safe.toLocaleString('en-PK')}`;
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return safe.toLocaleString('en-PK');
}

/**
 * Calculates auto Buy Cost for a customer based on Type and Package settings.
 * If Type is "Free", Buy Cost is always 0.
 */
export function calculateBuyCost(
  packageName: string,
  type: CustomerType,
  packages: PackageConfig[]
): number {
  if (type === 'Free') return 0;
  const normalized = packageName.trim().toLowerCase();
  if (!normalized) return 0;
  const match = packages.find(
    (pkg) => pkg.name.trim().toLowerCase() === normalized
  );
  return match ? Math.max(0, Number(match.buyCost) || 0) : 0;
}

/**
 * Normalizes a Pakistani phone number for display (preserves leading 0).
 */
export function cleanPhoneDisplay(raw: string): string {
  return String(raw ?? '').trim().replace(/^'+/, '');
}

/**
 * Builds a tel: href safely keeping leading 0 or + prefix.
 */
export function getCallHref(rawPhone: string): string {
  const cleaned = cleanPhoneDisplay(rawPhone).replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '#';
}

/**
 * Builds a WhatsApp wa.me link converting Pakistani leading 0 -> 92.
 */
export function getWhatsAppHref(rawPhone: string, message?: string): string {
  const digits = cleanPhoneDisplay(rawPhone).replace(/\D/g, '');
  if (!digits) return '#';

  let intl = digits;
  if (digits.startsWith('00')) {
    intl = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length >= 10 && digits.length <= 12) {
    intl = `92${digits.slice(1)}`;
  }

  const base = `https://wa.me/${intl}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

/**
 * Returns a short readable timestamp similar to the sheet style: e.g. "18/12.11am"
 */
export function formatShortDateTime(date: Date = new Date()): string {
  const day = date.getDate();
  const month = date.getMonth() + 1;
  let hours = date.getHours();
  const suffix = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;
  return `${day}/${month}.${hours}${suffix}`;
}

/**
 * Checks whether a customer record is a standalone Panel Top-Up entry
 * (no connection/name or explicit top-up-only marker).
 */
export function isTopUpOnlyRecord(record: CustomerRecord): boolean {
  return (
    record.topUp > 0 &&
    !record.packageName.trim() &&
    record.paid === 0 &&
    record.pending === 0
  );
}

/**
 * Returns the customer's payment method for display/filtering.
 * Returns '' when empty or when an unpaid legacy record defaulted to 'Cash'.
 */
export function getDisplayPaymentMethod(customer: CustomerRecord): string {
  if (!customer.method) return '';
  if ((Number(customer.paid) || 0) === 0 && customer.method === 'Cash') return '';
  return customer.method;
}

/**
 * Computes all Dashboard summary cards automatically from current records and settings.
 */
export function computeDashboardSummary(
  customers: CustomerRecord[],
  settings: AppSettings
): DashboardSummary {
  const paid = { count: 0, amount: 0 };
  const pending = { count: 0, amount: 0 };
  const newBucket = { count: 0, amount: 0 };
  const changeBucket = { count: 0, amount: 0 };
  const freeBucket = { count: 0, amount: 0 };

  const methods: Record<PaymentMethod, { count: number; amount: number }> = {
    Easypaisa: { count: 0, amount: 0 },
    JazzCash: { count: 0, amount: 0 },
    Raast: { count: 0, amount: 0 },
    Cash: { count: 0, amount: 0 },
  };

  const partnerMap = new Map<string, PartnerSummary>();
  for (const partner of settings.partners) {
    const trimmed = partner.name.trim();
    if (trimmed) {
      partnerMap.set(trimmed.toLowerCase(), {
        name: trimmed,
        usersCount: 0,
        collected: 0,
        pending: 0,
      });
    }
  }

  let totalUsers = 0;
  let totalCollected = 0;
  let totalPending = 0;
  let totalTopUp = 0;
  let usedBuyCost = 0;

  for (const c of customers) {
    const paidVal = Math.max(0, Number(c.paid) || 0);
    const pendingVal = Math.max(0, Number(c.pending) || 0);
    const topUpVal = Math.max(0, Number(c.topUp) || 0);

    totalTopUp += topUpVal;

    if (isTopUpOnlyRecord(c)) {
      continue;
    }

    totalUsers += 1;
    totalCollected += paidVal;
    totalPending += pendingVal;

    if (paidVal > 0) {
      paid.count += 1;
      paid.amount += paidVal;

      const methodKey: PaymentMethod =
        c.method !== '' && PAYMENT_METHODS.includes(c.method) ? c.method : 'Cash';
      methods[methodKey].count += 1;
      methods[methodKey].amount += paidVal;
    }

    if (pendingVal > 0) {
      pending.count += 1;
      pending.amount += pendingVal;
    }

    if (c.type === 'New') {
      newBucket.count += 1;
      newBucket.amount += paidVal + pendingVal;
    } else if (c.type === 'Change') {
      changeBucket.count += 1;
      changeBucket.amount += paidVal + pendingVal;
    } else if (c.type === 'Free') {
      freeBucket.count += 1;
      freeBucket.amount += paidVal;
    }

    const buyCost = calculateBuyCost(c.packageName, c.type, settings.packages);
    usedBuyCost += buyCost;

    if (settings.mode === 'partnership') {
      const rawPartner = (c.collectedBy || '').trim() || 'Unassigned';
      const key = rawPartner.toLowerCase();
      let entry = partnerMap.get(key);
      if (!entry) {
        entry = {
          name: rawPartner,
          usersCount: 0,
          collected: 0,
          pending: 0,
        };
        partnerMap.set(key, entry);
      }
      entry.usersCount += 1;
      entry.collected += paidVal;
      entry.pending += pendingVal;
    }
  }

  const openingBalance = Number(settings.openingBalance) || 0;
  const currentBalance = openingBalance + totalTopUp - usedBuyCost;

  return {
    totalUsers,
    totalCollected,
    totalPending,
    billing: {
      paid,
      pending,
      new: newBucket,
      change: changeBucket,
      free: freeBucket,
    },
    methods,
    partners: Array.from(partnerMap.values()),
    panel: {
      openingBalance,
      totalTopUp,
      usedBuyCost,
      currentBalance,
    },
  };
}

/**
 * Filters and sorts customer records according to search query and active filters.
 */
export function filterCustomers(
  customers: CustomerRecord[],
  filters: CustomerFilterState,
  mode: AppSettings['mode']
): CustomerRecord[] {
  const q = filters.search.trim().toLowerCase();

  const filtered = customers.filter((c) => {
    if (q) {
      const hay = `${c.connectionId} ${c.name} ${c.phone} ${c.note} ${c.packageName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (filters.status !== 'all') {
      if (filters.status === 'Paid' && !(c.paid > 0)) return false;
      if (filters.status === 'Pending' && !(c.pending > 0)) return false;
      if (filters.status === 'New' && c.type !== 'New') return false;
      if (filters.status === 'Change' && c.type !== 'Change') return false;
      if (filters.status === 'Free' && c.type !== 'Free') return false;
    }

    if (filters.method !== 'all') {
      const displayMethod = getDisplayPaymentMethod(c);
      if (filters.method === 'none') {
        if (displayMethod !== '') return false;
      } else if (displayMethod !== filters.method) {
        return false;
      }
    }

    if (mode === 'partnership' && filters.partner !== 'all') {
      const pName = (c.collectedBy || '').trim().toLowerCase();
      if (pName !== filters.partner.trim().toLowerCase()) return false;
    }

    return true;
  });

  if (filters.sortBy === 'name') {
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }
  if (filters.sortBy === 'pending-desc') {
    return [...filtered].sort((a, b) => b.pending - a.pending);
  }
  if (filters.sortBy === 'paid-desc') {
    return [...filtered].sort((a, b) => b.paid - a.paid);
  }
  if (filters.sortBy === 'id') {
    return [...filtered].sort((a, b) =>
      a.connectionId.localeCompare(b.connectionId, undefined, { numeric: true })
    );
  }

  return filtered;
}

/**
 * Transitions a customer's Pending balance into Paid.
 */
export function markCustomerAsPaid(
  record: CustomerRecord,
  methodOverride?: PaymentMethod,
  dateStamp: string = formatShortDateTime()
): CustomerRecord {
  const pendingAmount = Math.max(0, Number(record.pending) || 0);
  const currentPaid = Math.max(0, Number(record.paid) || 0);
  return {
    ...record,
    paid: currentPaid + pendingAmount,
    pending: 0,
    method: methodOverride ?? record.method,
    dateTime: dateStamp,
  };
}

/**
 * Builds a unique id string for new entities.
 */
export function createUid(prefix: string = 'rec'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

// ---------------------------------------------------------------------------
// CSV / TSV (Google Sheets & Excel) Import & Export
// ---------------------------------------------------------------------------

function parseNumeric(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[,Rs\sPKRpkrrs"]/gi, '').replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function normalizeMethod(raw: string | undefined, paid: number = 0): PaymentMethod | '' {
  const val = (raw ?? '').trim().toLowerCase();
  if (!val || val === '-' || val === '—' || val === 'none' || val === 'unpaid') {
    return paid > 0 ? 'Cash' : '';
  }
  if (val.includes('easy')) return 'Easypaisa';
  if (val.includes('jazz')) return 'JazzCash';
  if (val.includes('raast')) return 'Raast';
  if (val.includes('cash')) return 'Cash';
  return paid > 0 ? 'Cash' : '';
}

function normalizeCustomerType(raw: string | undefined): CustomerType {
  const val = (raw ?? '').trim().toLowerCase();
  const exact = CUSTOMER_TYPES.find((t) => t.toLowerCase() === val);
  if (exact) return exact;
  if (val.includes('free')) return 'Free';
  if (val.includes('new')) return 'New';
  if (val.includes('change') || val.includes('upgrade')) return 'Change';
  return 'Regular';
}

/**
 * Splits a single CSV/TSV line respecting double quotes.
 */
function splitDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export interface ParsedImportResult {
  records: CustomerRecord[];
  warnings: string[];
  detectedDelimiter: 'tab' | 'comma';
}

type ImportFieldKey = keyof Omit<
  CustomerRecord,
  | 'uid'
  | 'createdAt'
  | 'lastModifiedBy'
  | 'lastModifiedAt'
  | 'locationAddress'
  | 'locationLat'
  | 'locationLng'
  | 'paymentScreenshot'
  | 'paymentScreenshotName'
>;

const HEADER_ALIASES: Record<ImportFieldKey, string[]> = {
  connectionId: ['id', 'connection id', 'connectionid', 'user id', 'userid', 'code'],
  name: ['names', 'name', 'customer name', 'full name', 'customer', 'user'],
  packageName: ['package', 'pkg', 'plan', 'speed', 'pack'],
  paid: ['paid', 'received', 'amount paid', 'collected'],
  pending: ['pending', 'due', 'balance', 'remaining', 'unpaid'],
  method: ['method', 'payment method', 'pay method', 'via', 'payment'],
  collectedBy: ['collected by', 'collectedby', 'partner', 'by', 'receiver', 'collector'],
  type: ['type', 'status', 'category', 'kind'],
  dateTime: ['date & time', 'date and time', 'date', 'datetime', 'time', 'date/time'],
  phone: ['numbers', 'number', 'phone', 'mobile', 'contact', 'whatsapp', 'cell'],
  note: ['note', 'notes', 'remarks', 'comment', 'comments', 'extra'],
  topUp: ['top-up', 'topup', 'top up', 'panel top-up', 'panel topup', 'recharge'],
};

function matchHeaderColumn(header: string): ImportFieldKey | null {
  const norm = header.trim().toLowerCase().replace(/\s+/g, ' ');
  for (const key of Object.keys(HEADER_ALIASES) as Array<ImportFieldKey>) {
    if (HEADER_ALIASES[key].includes(norm)) {
      return key;
    }
  }
  return null;
}

/**
 * Parses CSV or TSV (Google Sheets copy-paste) text into CustomerRecord items.
 * Preserves leading zeros on mobile numbers (e.g., 03091756055 or ="03091756055").
 */
export function parseCsvOrTsv(
  text: string,
  defaultPartner: string = ''
): ParsedImportResult {
  const warnings: string[] = [];
  const cleanText = text.replace(/^\uFEFF/, '').trim();
  if (!cleanText) {
    return { records: [], warnings: ['No data found to import.'], detectedDelimiter: 'comma' };
  }

  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return { records: [], warnings: ['No rows found.'], detectedDelimiter: 'comma' };
  }

  const firstLine = lines[0];
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = tabCount >= commaCount && tabCount > 0 ? '\t' : ',';
  const detectedDelimiter: 'tab' | 'comma' = delimiter === '\t' ? 'tab' : 'comma';

  const firstCells = splitDelimitedLine(firstLine, delimiter);
  const columnMap = new Map<number, ImportFieldKey>();
  let matchedHeaders = 0;

  firstCells.forEach((cell, idx) => {
    const key = matchHeaderColumn(cell);
    if (key) {
      columnMap.set(idx, key);
      matchedHeaders += 1;
    }
  });

  const hasHeaderRow = matchedHeaders >= 2;
  const dataLines = hasHeaderRow ? lines.slice(1) : lines;

  // Fallback positional order matching the user's "kashif design" sheet columns
  const defaultOrder: Array<ImportFieldKey | null> = [
    'connectionId',
    'name',
    'packageName',
    'paid',
    'pending',
    'method',
    'collectedBy',
    'type',
    'dateTime',
    'phone',
    null, // Buy Cost (auto-calculated)
    'note',
    'topUp',
  ];

  if (!hasHeaderRow) {
    warnings.push(
      'No header row detected — mapping columns in standard sheet order (ID, Names, Package, Paid, Pending, Method, Collected By, Type, Date & Time, Numbers, Buy Cost, Note, Top-Up).'
    );
  }

  const records: CustomerRecord[] = [];
  const now = Date.now();

  dataLines.forEach((line, rowIdx) => {
    const cells = splitDelimitedLine(line, delimiter);
    const getCell = (field: ImportFieldKey): string => {
      if (hasHeaderRow) {
        for (const [idx, mapped] of columnMap.entries()) {
          if (mapped === field) return cells[idx] ?? '';
        }
        return '';
      }
      const pos = defaultOrder.indexOf(field);
      return pos >= 0 ? cells[pos] ?? '' : '';
    };

    const rawPhone = getCell('phone')
      .replace(/^="(.*)"$/, '$1')
      .replace(/^'/, '')
      .trim();

    const connectionId = getCell('connectionId').trim();
    const name = getCell('name').trim();
    const packageName = getCell('packageName').trim();
    const paid = parseNumeric(getCell('paid'));
    const pending = parseNumeric(getCell('pending'));
    const topUp = parseNumeric(getCell('topUp'));

    // Skip completely blank or pure summary rows
    if (!connectionId && !name && !packageName && paid === 0 && pending === 0 && topUp === 0) {
      return;
    }

    const type = normalizeCustomerType(getCell('type'));
    const method = normalizeMethod(getCell('method'), paid);
    const collectedBy = getCell('collectedBy').trim() || defaultPartner;

    if (!name && !connectionId && topUp === 0) {
      warnings.push(`Row ${rowIdx + 1}: missing both ID and Name.`);
    }

    records.push({
      uid: createUid('imp'),
      connectionId: connectionId || (topUp > 0 && !name ? 'top-up' : `row-${rowIdx + 1}`),
      name: name || (topUp > 0 ? 'Panel Top-Up' : connectionId || `Customer ${rowIdx + 1}`),
      packageName,
      paid,
      pending,
      method,
      collectedBy,
      type,
      dateTime: getCell('dateTime').trim(),
      phone: cleanPhoneDisplay(rawPhone),
      note: getCell('note').trim(),
      topUp,
      createdAt: now + rowIdx,
    });
  });

  if (records.length === 0) {
    warnings.push('No valid customer rows could be parsed.');
  }

  return { records, warnings, detectedDelimiter };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an Excel/Google-Sheets friendly CSV string.
 * When excelSafePhone is true, formats phone numbers as ="03091756055" so Excel never strips leading zeros.
 */
export function generateCsv(
  customers: CustomerRecord[],
  settings: AppSettings,
  excelSafePhone: boolean = false
): string {
  const isPartnership = settings.mode === 'partnership';
  const headers = [
    'ID',
    'Names',
    'Package',
    'Paid',
    'Pending',
    'Method',
    ...(isPartnership ? ['Collected By'] : []),
    'Type',
    'Date & Time',
    'Numbers',
    'Buy Cost',
    'Note',
    'Top-Up',
  ];

  const rows = customers.map((c) => {
    const buyCost = calculateBuyCost(c.packageName, c.type, settings.packages);
    const phoneDisplay = cleanPhoneDisplay(c.phone);
    const phoneCell =
      excelSafePhone && phoneDisplay ? `="${phoneDisplay}"` : phoneDisplay;

    return [
      c.connectionId,
      c.name,
      c.packageName,
      c.paid,
      c.pending,
      getDisplayPaymentMethod(c),
      ...(isPartnership ? [c.collectedBy] : []),
      c.type,
      c.dateTime,
      phoneCell,
      buyCost,
      c.note,
      c.topUp,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

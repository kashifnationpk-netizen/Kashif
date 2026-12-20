import type { AppData } from '../types/billing';
import {
  createDefaultReceivingMethods,
  createDefaultSettings,
  createInitialAppData,
} from './defaults';

const STORAGE_KEY = 'netbill_isp_data_v1';

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialAppData();
    }
    const parsed = JSON.parse(raw) as Partial<AppData>;
    const defaults = createDefaultSettings();

    const settings = {
      ...defaults,
      ...(parsed.settings ?? {}),
      partners:
        Array.isArray(parsed.settings?.partners) && parsed.settings.partners.length > 0
          ? parsed.settings.partners
          : defaults.partners,
      packages:
        Array.isArray(parsed.settings?.packages) && parsed.settings.packages.length > 0
          ? parsed.settings.packages
          : defaults.packages,
      openingBalance:
        typeof parsed.settings?.openingBalance === 'number' &&
        Number.isFinite(parsed.settings.openingBalance)
          ? parsed.settings.openingBalance
          : defaults.openingBalance,
      billingCycleExpiryDay:
        typeof parsed.settings?.billingCycleExpiryDay === 'number' &&
        parsed.settings.billingCycleExpiryDay >= 1 &&
        parsed.settings.billingCycleExpiryDay <= 28
          ? Math.round(parsed.settings.billingCycleExpiryDay)
          : 9,
      receivingMethods: {
        easypaisa: {
          ...createDefaultReceivingMethods().easypaisa,
          ...(parsed.settings?.receivingMethods?.easypaisa ?? {}),
        },
        jazzcash: {
          ...createDefaultReceivingMethods().jazzcash,
          ...(parsed.settings?.receivingMethods?.jazzcash ?? {}),
        },
        raast: {
          ...createDefaultReceivingMethods().raast,
          ...(parsed.settings?.receivingMethods?.raast ?? {}),
        },
        bank: {
          ...createDefaultReceivingMethods().bank,
          ...(parsed.settings?.receivingMethods?.bank ?? {}),
        },
      },
      setupComplete: Boolean(parsed.settings?.setupComplete),
    };

    const customers = Array.isArray(parsed.customers)
      ? parsed.customers.map((c) => ({
          ...c,
          phone: String(c.phone ?? ''),
          paid: Number(c.paid) || 0,
          pending: Number(c.pending) || 0,
          topUp: Number(c.topUp) || 0,
        }))
      : [];

    const activityLog = Array.isArray(parsed.activityLog)
      ? parsed.activityLog
      : [];

    const monthlyArchives = Array.isArray(parsed.monthlyArchives)
      ? parsed.monthlyArchives
      : [];

    return { settings, customers, activityLog, monthlyArchives };
  } catch {
    return createInitialAppData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable
  }
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

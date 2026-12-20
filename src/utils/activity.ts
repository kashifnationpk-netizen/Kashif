import type {
  ActivityAction,
  ActivityLogEntry,
  ActorInfo,
  CustomerRecord,
} from '../types/billing';
import { formatPKR } from './billing';

const MAX_LOG_ENTRIES = 300;

export function createActivityEntry(
  actor: ActorInfo,
  action: ActivityAction,
  target: string,
  details: string,
  timestamp: string = new Date().toISOString()
): ActivityLogEntry {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `act-${crypto.randomUUID().slice(0, 8)}`
      : `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id,
    timestamp,
    actorName: actor.name.trim() || 'Unknown',
    actorEmail: actor.email?.trim() || undefined,
    actorRole: actor.role,
    action,
    target: target.trim(),
    details: details.trim(),
  };
}

export function appendActivityLog(
  existing: ActivityLogEntry[],
  entry: ActivityLogEntry
): ActivityLogEntry[] {
  return [entry, ...existing].slice(0, MAX_LOG_ENTRIES);
}

/**
 * Generates a concise human-readable diff between an old and updated customer record.
 */
export function describeCustomerDiff(
  before: CustomerRecord,
  after: Omit<CustomerRecord, 'uid' | 'createdAt' | 'lastModifiedBy' | 'lastModifiedAt'>
): string {
  const changes: string[] = [];

  if (before.connectionId !== after.connectionId) {
    changes.push(`ID: ${before.connectionId} → ${after.connectionId}`);
  }
  if (before.name !== after.name) {
    changes.push(`Name: ${before.name} → ${after.name}`);
  }
  if (before.packageName !== after.packageName) {
    changes.push(`Package: ${before.packageName || '—'} → ${after.packageName || '—'}`);
  }
  if (before.paid !== after.paid) {
    changes.push(`Paid: ${formatPKR(before.paid)} → ${formatPKR(after.paid)}`);
  }
  if (before.pending !== after.pending) {
    changes.push(`Pending: ${formatPKR(before.pending)} → ${formatPKR(after.pending)}`);
  }
  if (before.method !== after.method) {
    changes.push(`Method: ${before.method || '—'} → ${after.method || '—'}`);
  }
  if (before.collectedBy !== after.collectedBy) {
    changes.push(`By: ${before.collectedBy || '—'} → ${after.collectedBy || '—'}`);
  }
  if (before.type !== after.type) {
    changes.push(`Type: ${before.type} → ${after.type}`);
  }
  if (before.phone !== after.phone) {
    changes.push(`Phone: ${before.phone || '—'} → ${after.phone || '—'}`);
  }
  if (before.topUp !== after.topUp) {
    changes.push(`Top-Up: ${formatPKR(before.topUp)} → ${formatPKR(after.topUp)}`);
  }
  if (before.note !== after.note) {
    changes.push(`Note updated`);
  }

  return changes.length > 0 ? changes.join(' · ') : 'Saved with no field changes';
}

export function formatActivityActionLabel(action: ActivityAction): string {
  switch (action) {
    case 'add_customer':
      return 'Added Customer';
    case 'edit_customer':
      return 'Edited Customer';
    case 'mark_paid':
      return 'Marked Paid';
    case 'delete_customer':
      return 'Deleted Customer';
    case 'add_topup':
      return 'Added Top-Up';
    case 'update_opening_balance':
      return 'Opening Balance';
    case 'update_settings':
      return 'Updated Settings';
    case 'update_packages':
      return 'Updated Packages';
    case 'update_partners':
      return 'Updated Partners';
    case 'import_data':
      return 'Imported Data';
    case 'clear_data':
      return 'Cleared Customers';
    case 'restore_backup':
      return 'Restored Backup';
    case 'share_access':
      return 'Shared Access';
    case 'revoke_access':
      return 'Removed Access';
    case 'sync_push':
      return 'Saved to Drive';
    case 'sync_pull':
      return 'Loaded from Drive';
    case 'close_month':
      return 'Closed Month';
    case 'delete_archive':
      return 'Deleted Archive';
    default:
      return 'Updated';
  }
}

export function formatActivityTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-PK', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Extracts a Google Drive file ID whether the user pastes a raw ID or a full Drive URL.
 */
export function extractDriveFileId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match =
    trimmed.match(/\/d\/([a-zA-Z0-9_-]{10,})/) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (match) return match[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  return '';
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

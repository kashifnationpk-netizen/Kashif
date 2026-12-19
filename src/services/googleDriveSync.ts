import type { AppData } from '../types/billing';

export const SHARED_DRIVE_FILENAME = 'NetBill-Shared-Data.json';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveFileMetadata {
  id: string;
  name: string;
  modifiedTime?: string;
  shared?: boolean;
  ownedByMe?: boolean;
  owners?: Array<{ displayName?: string; emailAddress?: string }>;
  capabilities?: { canEdit?: boolean; canShare?: boolean };
}

export interface DrivePermission {
  id: string;
  type: string;
  role: string;
  emailAddress?: string;
  displayName?: string;
}

export class DriveApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function driveFetch(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...options, headers });

  if (!res.ok) {
    let message = `Google Drive request failed (${res.status}).`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        message = String(errJson.error.message);
      }
    } catch {
      // Keep default message
    }
    throw new DriveApiError(message, res.status);
  }

  return res;
}

/**
 * Finds all non-trashed NetBill shared ledger files accessible to the user:
 * first checks files shared WITH the user by a Primary Owner, then files owned by the user.
 */
export async function findAccessibleLedgerFiles(
  token: string
): Promise<{ sharedWithMe: DriveFileMetadata[]; ownedByMe: DriveFileMetadata[] }> {
  const q = encodeURIComponent(
    `name = '${SHARED_DRIVE_FILENAME}' and trashed = false`
  );
  const fields = encodeURIComponent(
    'files(id,name,modifiedTime,shared,ownedByMe,owners(displayName,emailAddress),capabilities(canEdit,canShare))'
  );
  const url = `${DRIVE_FILES_URL}?q=${q}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=20`;
  const res = await driveFetch(url, token);
  const json = (await res.json()) as { files?: DriveFileMetadata[] };
  const files = json.files ?? [];

  return {
    sharedWithMe: files.filter((f) => !f.ownedByMe),
    ownedByMe: files.filter((f) => f.ownedByMe),
  };
}

/**
 * Reads metadata for a specific Drive file ID (used when joining via shared ID/link).
 */
export async function getDriveFileMetadata(
  token: string,
  fileId: string
): Promise<DriveFileMetadata> {
  const fields = encodeURIComponent(
    'id,name,modifiedTime,shared,ownedByMe,owners(displayName,emailAddress),capabilities(canEdit,canShare)'
  );
  const res = await driveFetch(
    `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?fields=${fields}`,
    token
  );
  return (await res.json()) as DriveFileMetadata;
}

/**
 * Downloads and parses the JSON ledger stored in the Primary Owner's Google Drive.
 */
export async function readLedgerFromDrive(
  token: string,
  fileId: string
): Promise<{ data: AppData; metadata: DriveFileMetadata }> {
  const metadata = await getDriveFileMetadata(token, fileId);
  const res = await driveFetch(
    `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`,
    token
  );
  const raw = (await res.json()) as Partial<AppData>;

  if (!raw || !raw.settings || !Array.isArray(raw.customers)) {
    throw new DriveApiError('The selected file is not a valid NetBill billing ledger.', 400);
  }

  return {
    metadata,
    data: {
      settings: raw.settings,
      customers: raw.customers,
      activityLog: Array.isArray(raw.activityLog) ? raw.activityLog : [],
    },
  };
}

/**
 * Creates a brand-new NetBill-Shared-Data.json file inside the Primary Owner's Google Drive.
 */
export async function createLedgerInPrimaryDrive(
  token: string,
  data: AppData
): Promise<DriveFileMetadata> {
  const metadata = {
    name: SHARED_DRIVE_FILENAME,
    mimeType: 'application/json',
    description: 'Shared ISP Billing & Customer Ledger managed by NetBill.',
    appProperties: { app: 'netbill-isp', version: '1' },
  };

  const boundary = `netbill_${Date.now().toString(36)}`;
  const payload = JSON.stringify(data, null, 2);

  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    payload,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await driveFetch(
    `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,name,modifiedTime,shared,ownedByMe,owners(displayName,emailAddress),capabilities(canEdit,canShare)`,
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  return (await res.json()) as DriveFileMetadata;
}

/**
 * Updates the single existing NetBill-Shared-Data.json file in place.
 * When an invited partner calls this, it writes directly to the PRIMARY OWNER's Drive file
 * without creating any copy in the partner's own Drive.
 */
export async function updateLedgerInDrive(
  token: string,
  fileId: string,
  data: AppData
): Promise<DriveFileMetadata> {
  const res = await driveFetch(
    `${DRIVE_UPLOAD_URL}/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,modifiedTime,shared,ownedByMe,owners(displayName,emailAddress),capabilities(canEdit,canShare)`,
    token,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(data, null, 2),
    }
  );

  return (await res.json()) as DriveFileMetadata;
}

/**
 * Lists sharing permissions on the Primary Owner's ledger file.
 */
export async function listFilePermissions(
  token: string,
  fileId: string
): Promise<DrivePermission[]> {
  const fields = encodeURIComponent('permissions(id,type,role,emailAddress,displayName)');
  const res = await driveFetch(
    `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}/permissions?fields=${fields}`,
    token
  );
  const json = (await res.json()) as { permissions?: DrivePermission[] };
  return json.permissions ?? [];
}

/**
 * Grants a partner full Editor access to the Primary Owner's single Drive file.
 * No duplicate file is created in the partner's Google Drive.
 */
export async function shareFileWithPartnerEmail(
  token: string,
  fileId: string,
  emailAddress: string
): Promise<DrivePermission> {
  const res = await driveFetch(
    `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}/permissions?sendNotificationEmail=true&fields=id,type,role,emailAddress,displayName`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'user',
        role: 'writer',
        emailAddress: emailAddress.trim(),
      }),
    }
  );
  return (await res.json()) as DrivePermission;
}

/**
 * Removes a partner's access permission from the Primary Owner's file.
 */
export async function revokePartnerAccess(
  token: string,
  fileId: string,
  permissionId: string
): Promise<void> {
  await driveFetch(
    `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}/permissions/${encodeURIComponent(permissionId)}`,
    token,
    { method: 'DELETE' }
  );
}

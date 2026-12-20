import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ActivityLogEntry,
  AppData,
  AppSettings,
  CustomerRecord,
  MonthlyArchiveRecord,
  WorkspaceMemberInfo,
} from '../types/billing';
import { sanitizeEmailKey } from '../utils/media';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface ActiveWorkspaceSession {
  workspaceId: string;
  businessName: string;
  ownerId: string;
  ownerEmail: string;
  role: 'owner' | 'editor' | 'viewer';
  isSharedWorkspace: boolean;
  displayName: string;
  email: string;
}

export interface WorkspaceSubscriptions {
  onSettings: (settings: AppSettings, businessName: string) => void;
  onCustomers: (customers: CustomerRecord[]) => void;
  onActivity: (entries: ActivityLogEntry[]) => void;
  onArchives: (archives: MonthlyArchiveRecord[]) => void;
  onMembers: (members: WorkspaceMemberInfo[]) => void;
  onError: (message: string) => void;
}

function toSafeId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now().toString(36)}`;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeCustomerPayload(customer: CustomerRecord): Record<string, unknown> {
  const safeUid = toSafeId(customer.uid, 'cust');
  const allowedMethod = ['', 'Easypaisa', 'JazzCash', 'Raast', 'Cash', 'Bank Transfer'].includes(
    customer.method
  )
    ? customer.method
    : (Math.max(0, Number(customer.paid) || 0) > 0 ? 'Cash' : '');
  const allowedType = ['Regular', 'New', 'Change', 'Free'].includes(customer.type)
    ? customer.type
    : 'Regular';

  const base: Record<string, unknown> = {
    uid: safeUid,
    connectionId: String(customer.connectionId ?? '').slice(0, 120),
    name: String(customer.name ?? '').slice(0, 160),
    packageName: String(customer.packageName ?? ''),
    paid: Math.max(0, Number(customer.paid) || 0),
    pending: Math.max(0, Number(customer.pending) || 0),
    method: allowedMethod,
    collectedBy: String(customer.collectedBy ?? ''),
    type: allowedType,
    dateTime: String(customer.dateTime ?? ''),
    phone: String(customer.phone ?? ''),
    note: String(customer.note ?? ''),
    topUp: Math.max(0, Number(customer.topUp) || 0),
    createdAt: Number.isFinite(customer.createdAt) ? customer.createdAt : Date.now(),
  };

  if (customer.lastModifiedBy) base.lastModifiedBy = String(customer.lastModifiedBy);
  if (customer.lastModifiedAt) base.lastModifiedAt = String(customer.lastModifiedAt);
  if (customer.locationAddress !== undefined && customer.locationAddress !== '') {
    base.locationAddress = String(customer.locationAddress);
  }
  if (typeof customer.locationLat === 'number' && Number.isFinite(customer.locationLat)) {
    base.locationLat = customer.locationLat;
  }
  if (typeof customer.locationLng === 'number' && Number.isFinite(customer.locationLng)) {
    base.locationLng = customer.locationLng;
  }
  if (customer.paymentScreenshot) {
    base.paymentScreenshot = customer.paymentScreenshot;
  }
  if (customer.paymentScreenshotName) {
    base.paymentScreenshotName = String(customer.paymentScreenshotName);
  }

  return stripUndefined(base);
}

function sanitizeActivityPayload(entry: ActivityLogEntry): Record<string, unknown> {
  const allowedRole = ['owner', 'partner', 'local'].includes(entry.actorRole)
    ? entry.actorRole
    : 'local';

  const payload: Record<string, unknown> = {
    id: toSafeId(entry.id, 'act'),
    timestamp: String(entry.timestamp || new Date().toISOString()).slice(0, 64),
    actorName: String(entry.actorName || 'User').slice(0, 120),
    actorRole: allowedRole,
    action: String(entry.action || 'update_settings').slice(0, 64),
    target: String(entry.target || 'Workspace').slice(0, 200),
    details: String(entry.details || '').slice(0, 1000),
  };
  if (entry.actorEmail) {
    payload.actorEmail = String(entry.actorEmail).slice(0, 200);
  }
  return payload;
}

function sanitizeArchivePayload(archive: MonthlyArchiveRecord): Record<string, unknown> {
  return stripUndefined({
    id: toSafeId(archive.id, 'arch'),
    label: String(archive.label || 'Month').slice(0, 40),
    year: Number(archive.year) || new Date().getFullYear(),
    monthIndex: Number(archive.monthIndex) || 0,
    startDate: String(archive.startDate || '').slice(0, 20),
    expiryDate: String(archive.expiryDate || '').slice(0, 20),
    closedAt: String(archive.closedAt || new Date().toISOString()).slice(0, 64),
    closedBy: String(archive.closedBy || 'Owner').slice(0, 120),
    mode: archive.mode === 'solo' ? 'solo' : 'partnership',
    openingBalance: Number(archive.openingBalance) || 0,
    closingBalance: Number(archive.closingBalance) || 0,
    summary: archive.summary,
    customers: Array.isArray(archive.customers) ? archive.customers.slice(0, 2000) : [],
  });
}

function sanitizeSettingsForCloud(settings: AppSettings): Record<string, unknown> {
  return stripUndefined({
    businessName: String(settings.businessName || 'Easy Business').slice(0, 120),
    mode: settings.mode === 'solo' ? 'solo' : 'partnership',
    partners: settings.partners ?? [],
    packages: settings.packages ?? [],
    openingBalance: Number(settings.openingBalance) || 0,
    setupComplete: Boolean(settings.setupComplete),
    billingCycleExpiryDay:
      typeof settings.billingCycleExpiryDay === 'number' ? settings.billingCycleExpiryDay : 9,
    receivingMethods: settings.receivingMethods,
  });
}

/**
 * Resolves the signed-in user's workspace:
 * 1) Checks `/invites` matching the user's email -> automatically joins owner's shared workspace.
 * 2) Otherwise checks `/users/{uid}` for an existing personal workspace.
 * 3) Otherwise creates a new workspace for this user.
 */
export async function resolveOrCreateWorkspace(
  user: User,
  localData: AppData
): Promise<ActiveWorkspaceSession> {
  const email = (user.email || '').trim().toLowerCase();
  const displayName = (user.displayName || email.split('@')[0] || 'Owner').trim().slice(0, 120);
  const memberKey = sanitizeEmailKey(email);
  const nowIso = new Date().toISOString();

  // 1) Check if this email has been invited as a partner to any shared workspace
  if (email) {
    try {
      const inviteQuery = query(
        collection(db, 'invites'),
        where('email', '==', email),
        limit(5)
      );
      const inviteSnap = await getDocs(inviteQuery);
      for (const invDoc of inviteSnap.docs) {
        const inv = invDoc.data() as {
          workspaceId?: string;
          businessName?: string;
          ownerEmail?: string;
          ownerId?: string;
          role?: 'editor' | 'viewer';
        };
        if (!inv.workspaceId) continue;
        // Verify member entry still exists in owner's workspace
        try {
          const memberSnap = await getDoc(
            doc(db, 'workspaces', inv.workspaceId, 'members', memberKey)
          );
          if (memberSnap.exists()) {
            const memberData = memberSnap.data() as { role?: 'editor' | 'viewer' };
            const role = memberData.role === 'viewer' ? 'viewer' : 'editor';

            // Update user profile to remember latest workspace
            await setDoc(
              doc(db, 'users', user.uid),
              {
                uid: user.uid,
                email,
                displayName,
                workspaceId: inv.workspaceId,
                updatedAt: nowIso,
              },
              { merge: true }
            );

            return {
              workspaceId: inv.workspaceId,
              businessName: inv.businessName || 'Easy Business',
              ownerId: inv.ownerId || '',
              ownerEmail: inv.ownerEmail || '',
              role,
              isSharedWorkspace: inv.ownerId !== user.uid,
              displayName,
              email,
            };
          }
        } catch {
          // Invite revoked or inaccessible — keep checking
        }
      }
    } catch {
      // Continue to own workspace check
    }
  }

  // 2) Check existing user profile -> workspace
  const defaultWorkspaceId = toSafeId(`ws-${user.uid.slice(0, 24)}`, 'ws');
  let workspaceId = defaultWorkspaceId;

  const userRef = doc(db, 'users', user.uid);
  const userSnap = await getDoc(userRef);

  if (userSnap.exists()) {
    const profile = userSnap.data() as { workspaceId?: string };
    if (profile.workspaceId) {
      workspaceId = profile.workspaceId;
    }
  }

  // Check if that workspace exists and is readable
  try {
    const wsSnap = await getDoc(doc(db, 'workspaces', workspaceId));
    if (wsSnap.exists()) {
      const ws = wsSnap.data() as {
        id: string;
        ownerId: string;
        ownerEmail: string;
        businessName: string;
      };
      const isOwner = ws.ownerId === user.uid;
      let role: 'owner' | 'editor' | 'viewer' = isOwner ? 'owner' : 'viewer';
      if (!isOwner && memberKey) {
        const memSnap = await getDoc(doc(db, 'workspaces', workspaceId, 'members', memberKey));
        if (memSnap.exists()) {
          role = memSnap.data().role === 'viewer' ? 'viewer' : 'editor';
        }
      }

      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          email,
          displayName,
          workspaceId: ws.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      return {
        workspaceId: ws.id,
        businessName: ws.businessName || 'Easy Business',
        ownerId: ws.ownerId,
        ownerEmail: ws.ownerEmail,
        role,
        isSharedWorkspace: !isOwner,
        displayName,
        email,
      };
    }
  } catch {
    // Fallback: create personal workspace below
    workspaceId = defaultWorkspaceId;
  }

  // 3) Create brand new personal workspace for this user
  const wsBusinessName = String(localData.settings.businessName || 'Easy Business').slice(0, 120);
  try {
    await setDoc(doc(db, 'workspaces', workspaceId), {
      id: workspaceId,
      ownerId: user.uid,
      ownerEmail: email,
      businessName: wsBusinessName,
      settings: sanitizeSettingsForCloud(localData.settings),
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await setDoc(userRef, {
      uid: user.uid,
      email,
      displayName,
      workspaceId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}`);
  }

  return {
    workspaceId,
    businessName: wsBusinessName,
    ownerId: user.uid,
    ownerEmail: email,
    role: 'owner',
    isSharedWorkspace: false,
    displayName,
    email,
  };
}

/**
 * Uploads existing local customer records, settings, and archives into the cloud workspace.
 */
export async function migrateLocalDataToWorkspace(
  workspaceId: string,
  localData: AppData
): Promise<number> {
  const wsPath = `workspaces/${workspaceId}`;
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      businessName: String(localData.settings.businessName || 'Easy Business').slice(0, 120),
      settings: sanitizeSettingsForCloud(localData.settings),
      updatedAt: nowIso,
    });

    const customers = localData.customers || [];
    const chunkSize = 400;
    for (let i = 0; i < customers.length; i += chunkSize) {
      const batch = writeBatch(db);
      const slice = customers.slice(i, i + chunkSize);
      for (const customer of slice) {
        const payload = sanitizeCustomerPayload(customer);
        batch.set(
          doc(db, 'workspaces', workspaceId, 'customers', String(payload.uid)),
          payload
        );
      }
      await batch.commit();
    }

    const archives = localData.monthlyArchives || [];
    for (const arch of archives) {
      const payload = sanitizeArchivePayload(arch);
      await setDoc(
        doc(db, 'workspaces', workspaceId, 'archives', String(payload.id)),
        payload
      );
    }

    return customers.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export function subscribeWorkspace(
  workspaceId: string,
  callbacks: WorkspaceSubscriptions
): () => void {
  const unsubs: Unsubscribe[] = [];

  // 1) Workspace document (settings & business name)
  unsubs.push(
    onSnapshot(
      doc(db, 'workspaces', workspaceId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as {
          businessName?: string;
          settings?: AppSettings;
        };
        if (data.settings) {
          callbacks.onSettings(data.settings, data.businessName || 'Easy Business');
        }
      },
      (err) => {
        callbacks.onError(`Settings sync error: ${err.message}`);
      }
    )
  );

  // 2) Customers collection
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', workspaceId, 'customers'), limit(500)),
      (snap) => {
        const rows: CustomerRecord[] = snap.docs.map((d) => d.data() as CustomerRecord);
        rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        callbacks.onCustomers(rows);
      },
      (err) => {
        callbacks.onError(`Customer sync error: ${err.message}`);
      }
    )
  );

  // 3) Activity log collection
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', workspaceId, 'activity'), limit(200)),
      (snap) => {
        const rows: ActivityLogEntry[] = snap.docs.map((d) => d.data() as ActivityLogEntry);
        rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        callbacks.onActivity(rows);
      },
      (err) => {
        callbacks.onError(`Activity sync error: ${err.message}`);
      }
    )
  );

  // 4) Monthly archives collection
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', workspaceId, 'archives'), limit(60)),
      (snap) => {
        const rows: MonthlyArchiveRecord[] = snap.docs.map(
          (d) => d.data() as MonthlyArchiveRecord
        );
        rows.sort((a, b) => b.closedAt.localeCompare(a.closedAt));
        callbacks.onArchives(rows);
      },
      (err) => {
        callbacks.onError(`Archive sync error: ${err.message}`);
      }
    )
  );

  // 5) Members collection
  unsubs.push(
    onSnapshot(
      collection(db, 'workspaces', workspaceId, 'members'),
      (snap) => {
        const rows: WorkspaceMemberInfo[] = snap.docs.map(
          (d) => d.data() as WorkspaceMemberInfo
        );
        rows.sort((a, b) => a.name.localeCompare(b.name));
        callbacks.onMembers(rows);
      },
      (err) => {
        callbacks.onError(`Team sync error: ${err.message}`);
      }
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

export async function syncWorkspaceSettings(
  workspaceId: string,
  settings: AppSettings
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      businessName: String(settings.businessName || 'Easy Business').slice(0, 120),
      settings: sanitizeSettingsForCloud(settings),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}`);
  }
}

export async function syncCustomerUpsert(
  workspaceId: string,
  customer: CustomerRecord
): Promise<void> {
  const payload = sanitizeCustomerPayload(customer);
  const path = `workspaces/${workspaceId}/customers/${payload.uid}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'customers', String(payload.uid)), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCustomersBatch(
  workspaceId: string,
  customers: CustomerRecord[]
): Promise<void> {
  try {
    const chunkSize = 400;
    for (let i = 0; i < customers.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const c of customers.slice(i, i + chunkSize)) {
        const payload = sanitizeCustomerPayload(c);
        batch.set(
          doc(db, 'workspaces', workspaceId, 'customers', String(payload.uid)),
          payload
        );
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/customers`);
  }
}

export async function syncCustomerDelete(
  workspaceId: string,
  customerUid: string
): Promise<void> {
  const safeId = toSafeId(customerUid, 'cust');
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'customers', safeId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `workspaces/${workspaceId}/customers/${safeId}`
    );
  }
}

export async function syncReplaceAllCustomers(
  workspaceId: string,
  existingUids: string[],
  nextCustomers: CustomerRecord[]
): Promise<void> {
  try {
    const nextUidSet = new Set(nextCustomers.map((c) => toSafeId(c.uid, 'cust')));
    const toDelete = existingUids
      .map((u) => toSafeId(u, 'cust'))
      .filter((u) => !nextUidSet.has(u));

    const ops: Array<{ type: 'delete' | 'set'; id: string; payload?: Record<string, unknown> }> = [
      ...toDelete.map((id) => ({ type: 'delete' as const, id })),
      ...nextCustomers.map((c) => {
        const payload = sanitizeCustomerPayload(c);
        return { type: 'set' as const, id: String(payload.uid), payload };
      }),
    ];

    const chunkSize = 400;
    for (let i = 0; i < ops.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + chunkSize)) {
        const ref = doc(db, 'workspaces', workspaceId, 'customers', op.id);
        if (op.type === 'delete') {
          batch.delete(ref);
        } else if (op.payload) {
          batch.set(ref, op.payload);
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/customers`);
  }
}

export async function syncActivityAdd(
  workspaceId: string,
  entry: ActivityLogEntry
): Promise<void> {
  const payload = sanitizeActivityPayload(entry);
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'activity', String(payload.id)), payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `workspaces/${workspaceId}/activity/${payload.id}`
    );
  }
}

export async function syncArchiveAdd(
  workspaceId: string,
  archive: MonthlyArchiveRecord
): Promise<void> {
  const payload = sanitizeArchivePayload(archive);
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'archives', String(payload.id)), payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `workspaces/${workspaceId}/archives/${payload.id}`
    );
  }
}

export async function syncArchiveDelete(
  workspaceId: string,
  archiveId: string
): Promise<void> {
  const safeId = toSafeId(archiveId, 'arch');
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'archives', safeId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `workspaces/${workspaceId}/archives/${safeId}`
    );
  }
}

export async function invitePartnerMember(params: {
  workspaceId: string;
  businessName: string;
  ownerId: string;
  ownerEmail: string;
  addedByName: string;
  partnerName: string;
  partnerEmail: string;
  role: 'editor' | 'viewer';
}): Promise<WorkspaceMemberInfo> {
  const cleanEmail = params.partnerEmail.trim().toLowerCase();
  const cleanName = params.partnerName.trim() || cleanEmail.split('@')[0] || 'Partner';
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid partner email address.');
  }

  const memberKey = sanitizeEmailKey(cleanEmail);
  const inviteId = toSafeId(`${params.workspaceId}__${memberKey}`, 'inv');
  const nowIso = new Date().toISOString();

  const memberInfo: WorkspaceMemberInfo = {
    email: cleanEmail,
    name: cleanName.slice(0, 120),
    role: params.role,
    addedBy: params.addedByName.slice(0, 120),
    addedAt: nowIso,
  };

  try {
    await setDoc(
      doc(db, 'workspaces', params.workspaceId, 'members', memberKey),
      memberInfo
    );
    await setDoc(doc(db, 'invites', inviteId), {
      email: cleanEmail,
      workspaceId: params.workspaceId,
      businessName: params.businessName.slice(0, 120),
      ownerEmail: params.ownerEmail.toLowerCase(),
      ownerId: params.ownerId,
      role: params.role,
      createdAt: nowIso,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${params.workspaceId}/members/${memberKey}`);
  }

  return memberInfo;
}

export async function updatePartnerMemberRole(params: {
  workspaceId: string;
  partnerEmail: string;
  partnerName: string;
  role: 'editor' | 'viewer';
  businessName: string;
  ownerId: string;
  ownerEmail: string;
}): Promise<void> {
  const cleanEmail = params.partnerEmail.trim().toLowerCase();
  const memberKey = sanitizeEmailKey(cleanEmail);
  const inviteId = toSafeId(`${params.workspaceId}__${memberKey}`, 'inv');

  try {
    await updateDoc(doc(db, 'workspaces', params.workspaceId, 'members', memberKey), {
      name: params.partnerName.slice(0, 120),
      role: params.role,
    });
    await setDoc(
      doc(db, 'invites', inviteId),
      {
        email: cleanEmail,
        workspaceId: params.workspaceId,
        businessName: params.businessName.slice(0, 120),
        ownerEmail: params.ownerEmail.toLowerCase(),
        ownerId: params.ownerId,
        role: params.role,
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${params.workspaceId}/members/${memberKey}`);
  }
}

export async function removePartnerMember(
  workspaceId: string,
  partnerEmail: string
): Promise<void> {
  const cleanEmail = partnerEmail.trim().toLowerCase();
  const memberKey = sanitizeEmailKey(cleanEmail);
  const inviteId = toSafeId(`${workspaceId}__${memberKey}`, 'inv');

  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberKey));
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workspaces/${workspaceId}/members/${memberKey}`);
  }
}

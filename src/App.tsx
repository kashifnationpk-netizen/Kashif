import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutGrid,
  Users,
  History,
  FileSpreadsheet,
  Settings as SettingsIcon,
  Plus,
  Calendar,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AccountMode,
  ActiveTab,
  ActivityAction,
  ActorInfo,
  AppData,
  AppSettings,
  CustomerFilterState,
  CustomerRecord,
  PartnerConfig,
  PaymentMethod,
  SharedPartnerMember,
  StatusFilter,
} from './types/billing';
import {
  computeDashboardSummary,
  createUid,
  filterCustomers,
  formatPKR,
  markCustomerAsPaid,
} from './utils/billing';
import {
  appendActivityLog,
  createActivityEntry,
  describeCustomerDiff,
} from './utils/activity';
import {
  createMonthlyArchive,
  getBillingCycleWindow,
  prepareNextMonthCustomers,
} from './utils/months';
import { createSeedCustomers } from './utils/defaults';
import { loadAppData, saveAppData } from './utils/storage';
import {
  clearCachedGoogleToken,
  formatGoogleAuthError,
  getGoogleAccessToken,
  initGoogleAuth,
  signInWithGoogle,
  signOutGoogle,
} from './services/googleAuth';
import {
  createLedgerInPrimaryDrive,
  DriveApiError,
  findAccessibleLedgerFiles,
  getDriveFileMetadata,
  readLedgerFromDrive,
  revokePartnerAccess,
  shareFileWithPartnerEmail,
  updateLedgerInDrive,
  type DriveFileMetadata,
} from './services/googleDriveSync';
import { SetupWizard } from './components/SetupWizard';
import { DashboardView } from './components/DashboardView';
import { CustomersView } from './components/CustomersView';
import { CustomerFormSheet } from './components/CustomerFormSheet';
import { ImportExportView } from './components/ImportExportView';
import { SettingsView } from './components/SettingsView';
import { ActivityLogView } from './components/ActivityLogView';
import { GoogleSyncCard } from './components/GoogleSyncCard';
import { QuickTopUpModal } from './components/QuickTopUpModal';
import { MarkPaidModal } from './components/MarkPaidModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MonthlyHistoryView } from './components/MonthlyHistoryView';
import { CloseMonthModal, type CloseMonthOptions } from './components/CloseMonthModal';

const DEFAULT_FILTERS: CustomerFilterState = {
  search: '',
  status: 'all',
  method: 'all',
  partner: 'all',
  sortBy: 'default',
};

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof LayoutGrid }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'activity', label: 'Activity', icon: History },
  { id: 'import', label: 'Import', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

const DESKTOP_NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof LayoutGrid }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'months', label: 'Months', icon: Calendar },
  { id: 'activity', label: 'Activity', icon: History },
  { id: 'import', label: 'Import', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [data, setData] = useState<AppData>(() => {
    const loaded = loadAppData();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' && !loaded.settings.setupComplete) {
        return {
          ...loaded,
          settings: { ...loaded.settings, setupComplete: true },
        };
      }
    }
    return loaded;
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [filters, setFilters] = useState<CustomerFilterState>(DEFAULT_FILTERS);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<CustomerRecord | null>(null);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [closeMonthOpen, setCloseMonthOpen] = useState(false);
  const [forceSetupWizard, setForceSetupWizard] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Google Workspace Auth & Drive Sync state (access token held in memory only inside googleAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [availableSharedFiles, setAvailableSharedFiles] = useState<DriveFileMetadata[]>([]);
  const [availableOwnedFiles, setAvailableOwnedFiles] = useState<DriveFileMetadata[]>([]);
  const [pendingInviteFileId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('driveFile') ?? '';
  });

  useEffect(() => {
    saveAppData(data);
  }, [data]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setSyncError(null);
        refreshAccessibleFiles(token);
      },
      () => {
        setGoogleUser(null);
      },
      (errMessage) => {
        setSyncError(errMessage);
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = (message: string) => setToast(message);

  // Determine who is currently making edits (Google identity when signed in, else local partner/owner)
  const currentActor: ActorInfo = useMemo(() => {
    if (googleUser) {
      const email = googleUser.email ?? undefined;
      const ownerEmail = data.settings.syncMeta?.primaryOwnerEmail;
      const isOwner =
        !ownerEmail ||
        (Boolean(email) && ownerEmail.toLowerCase() === email!.toLowerCase());
      return {
        name: googleUser.displayName || googleUser.email || 'Google User',
        email,
        role: isOwner ? 'owner' : 'partner',
      };
    }

    const fallbackName =
      data.settings.activeLocalActor ||
      data.settings.partners[0]?.name ||
      'Owner';
    return {
      name: fallbackName,
      role: 'local',
    };
  }, [googleUser, data.settings]);

  const summary = useMemo(
    () => computeDashboardSummary(data.customers, data.settings),
    [data.customers, data.settings]
  );

  const filteredCustomers = useMemo(
    () => filterCustomers(data.customers, filters, data.settings.mode),
    [data.customers, filters, data.settings.mode]
  );

  const monthlyArchives = useMemo(
    () => (Array.isArray(data.monthlyArchives) ? data.monthlyArchives : []),
    [data.monthlyArchives]
  );

  const currentCycle = useMemo(
    () => getBillingCycleWindow(new Date(), data.settings.billingCycleExpiryDay),
    [data.settings.billingCycleExpiryDay]
  );

  const alreadyArchivedThisCycle = useMemo(
    () =>
      monthlyArchives.some(
        (a) =>
          a.year === currentCycle.year &&
          a.monthIndex === currentCycle.monthIndex
      ),
    [monthlyArchives, currentCycle]
  );

  // Helper to attach an Activity Log entry to any state mutation
  const withActivity = (
    prev: AppData,
    action: ActivityAction,
    target: string,
    details: string
  ) => appendActivityLog(prev.activityLog, createActivityEntry(currentActor, action, target, details));

  // ---------------------------------------------------------------------------
  // Google Auth & Drive Sync Handlers
  // ---------------------------------------------------------------------------

  const handleDriveError = (err: unknown) => {
    if (err instanceof DriveApiError && err.status === 401) {
      clearCachedGoogleToken();
      setGoogleUser(null);
      setSyncError('Google session expired. Please sign in with Google again.');
      return;
    }
    const msg = err instanceof Error ? err.message : 'Google Drive action failed.';
    setSyncError(msg);
  };

  const refreshAccessibleFiles = async (tokenOverride?: string) => {
    const token = tokenOverride ?? getGoogleAccessToken();
    if (!token) return;
    setIsSyncing(true);
    setSyncError(null);
    try {
      const files = await findAccessibleLedgerFiles(token);
      setAvailableSharedFiles(files.sharedWithMe);
      setAvailableOwnedFiles(files.ownedByMe);
    } catch (err) {
      handleDriveError(err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleSigningIn(true);
    setSyncError(null);
    try {
      const signInResult = await signInWithGoogle();
      if (!signInResult) {
        // Redirect flow started on standalone mobile app
        return;
      }
      const { user, accessToken } = signInResult;
      setGoogleUser(user);
      setActiveTab('settings');

      // Ensure setup screen doesn't block Google users
      if (!data.settings.setupComplete || forceSetupWizard) {
        setData((prev) => ({
          ...prev,
          settings: { ...prev.settings, setupComplete: true },
        }));
        setForceSetupWizard(false);
      }

      // If opened via partner invite link (?driveFile=...), load directly from the primary owner's file!
      if (pendingInviteFileId) {
        try {
          const { data: remote, metadata } = await readLedgerFromDrive(
            accessToken,
            pendingInviteFileId
          );
          const owner = metadata.owners?.[0];
          const entry = createActivityEntry(
            {
              name: user.displayName || user.email || 'Partner',
              email: user.email ?? undefined,
              role: metadata.ownedByMe ? 'owner' : 'partner',
            },
            'sync_pull',
            metadata.name,
            `Connected to shared ledger owned by ${owner?.emailAddress || 'primary owner'}`
          );
          setData({
            settings: {
              ...remote.settings,
              setupComplete: true,
              syncMeta: {
                driveFileId: metadata.id,
                driveFileName: metadata.name,
                primaryOwnerEmail:
                  owner?.emailAddress || remote.settings.syncMeta?.primaryOwnerEmail,
                primaryOwnerName:
                  owner?.displayName || remote.settings.syncMeta?.primaryOwnerName,
                lastSyncedAt: new Date().toISOString(),
                remoteModifiedTime: metadata.modifiedTime,
              },
            },
            customers: remote.customers,
            activityLog: appendActivityLog(remote.activityLog, entry),
          });
          showToast(`Connected to shared ledger (${owner?.emailAddress || 'Partner'}).`);
          setActiveTab('overview');
          return;
        } catch (inviteErr) {
          handleDriveError(inviteErr);
        }
      }

      await refreshAccessibleFiles(accessToken);
      showToast(`Signed in as ${user.displayName || user.email}.`);
    } catch (err) {
      setSyncError(formatGoogleAuthError(err));
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogle();
    setGoogleUser(null);
    setAvailableSharedFiles([]);
    setAvailableOwnedFiles([]);
    setSyncError(null);
    showToast('Signed out of Google.');
  };

  const handleCreatePrimaryFile = async () => {
    const token = getGoogleAccessToken();
    if (!token || !googleUser) {
      setSyncError('Please sign in with Google first.');
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const syncEntry = createActivityEntry(
        currentActor,
        'sync_push',
        'NetBill-Shared-Data.json',
        `Created primary Google Drive ledger (${data.customers.length} customers)`
      );
      const payload: AppData = {
        ...data,
        settings: {
          ...data.settings,
          syncMeta: {
            primaryOwnerEmail: googleUser.email ?? undefined,
            primaryOwnerName: googleUser.displayName ?? undefined,
            lastSyncedAt: new Date().toISOString(),
          },
        },
        activityLog: appendActivityLog(data.activityLog, syncEntry),
      };

      const created = await createLedgerInPrimaryDrive(token, payload);
      setData({
        ...payload,
        settings: {
          ...payload.settings,
          syncMeta: {
            driveFileId: created.id,
            driveFileName: created.name,
            primaryOwnerEmail: googleUser.email ?? undefined,
            primaryOwnerName: googleUser.displayName ?? undefined,
            lastSyncedAt: new Date().toISOString(),
            remoteModifiedTime: created.modifiedTime,
          },
        },
      });
      showToast('Created shared ledger in your Google Drive.');
    } catch (err) {
      handleDriveError(err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConnectExistingFile = async (fileId: string) => {
    const token = getGoogleAccessToken();
    if (!token || !googleUser) {
      setSyncError('Please sign in with Google first.');
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const { data: remote, metadata } = await readLedgerFromDrive(token, fileId);
      const owner = metadata.owners?.[0];
      const pullEntry = createActivityEntry(
        {
          name: googleUser.displayName || googleUser.email || 'User',
          email: googleUser.email ?? undefined,
          role: metadata.ownedByMe ? 'owner' : 'partner',
        },
        'sync_pull',
        metadata.name,
        `Connected directly to ${metadata.ownedByMe ? 'your' : owner?.emailAddress || "partner's"} Google Drive file`
      );
      setData({
        settings: {
          ...remote.settings,
          setupComplete: true,
          syncMeta: {
            driveFileId: metadata.id,
            driveFileName: metadata.name,
            primaryOwnerEmail:
              owner?.emailAddress || remote.settings.syncMeta?.primaryOwnerEmail,
            primaryOwnerName:
              owner?.displayName || remote.settings.syncMeta?.primaryOwnerName,
            lastSyncedAt: new Date().toISOString(),
            remoteModifiedTime: metadata.modifiedTime,
          },
        },
        customers: remote.customers,
        activityLog: appendActivityLog(remote.activityLog, pullEntry),
      });
      showToast('Connected to shared Google Drive ledger.');
    } catch (err) {
      handleDriveError(err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePushToDrive = async () => {
    const token = getGoogleAccessToken();
    const fileId = data.settings.syncMeta?.driveFileId;
    if (!token || !fileId) {
      setSyncError('Sign in and connect a Drive file first.');
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      // Conflict check: warn if partner saved a newer version since our last pull/push
      const latestMeta = await getDriveFileMetadata(token, fileId);
      const lastKnown = data.settings.syncMeta?.remoteModifiedTime;
      if (lastKnown && latestMeta.modifiedTime && latestMeta.modifiedTime !== lastKnown) {
        setSyncError(
          'Your partner saved newer changes in Google Drive. Please tap "Pull Latest Changes" first so you do not overwrite their updates.'
        );
        return;
      }

      const syncEntry = createActivityEntry(
        currentActor,
        'sync_push',
        latestMeta.name,
        `Saved ${data.customers.length} customers to ${latestMeta.ownedByMe ? 'your' : "primary owner's"} Drive`
      );
      const payload: AppData = {
        ...data,
        activityLog: appendActivityLog(data.activityLog, syncEntry),
      };
      const updated = await updateLedgerInDrive(token, fileId, payload);
      setData({
        ...payload,
        settings: {
          ...payload.settings,
          syncMeta: {
            ...payload.settings.syncMeta,
            driveFileId: updated.id,
            driveFileName: updated.name,
            lastSyncedAt: new Date().toISOString(),
            remoteModifiedTime: updated.modifiedTime,
          },
        },
      });
      showToast('Saved changes to primary Google Drive.');
    } catch (err) {
      handleDriveError(err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullFromDrive = async () => {
    const token = getGoogleAccessToken();
    const fileId = data.settings.syncMeta?.driveFileId;
    if (!token || !fileId) {
      setSyncError('Sign in and connect a Drive file first.');
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const { data: remote, metadata } = await readLedgerFromDrive(token, fileId);
      const owner = metadata.owners?.[0];
      setData({
        settings: {
          ...remote.settings,
          setupComplete: true,
          syncMeta: {
            driveFileId: metadata.id,
            driveFileName: metadata.name,
            primaryOwnerEmail:
              owner?.emailAddress || remote.settings.syncMeta?.primaryOwnerEmail,
            primaryOwnerName:
              owner?.displayName || remote.settings.syncMeta?.primaryOwnerName,
            lastSyncedAt: new Date().toISOString(),
            remoteModifiedTime: metadata.modifiedTime,
          },
        },
        customers: remote.customers,
        activityLog: remote.activityLog,
      });
      showToast(`Loaded latest changes (${remote.customers.length} customers).`);
    } catch (err) {
      handleDriveError(err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAddPartnerAccess = async (partner: {
    name: string;
    email: string;
    phone: string;
  }) => {
    const token = getGoogleAccessToken();
    const fileId = data.settings.syncMeta?.driveFileId;
    setSyncError(null);

    let permissionId: string | undefined;
    let accessStatus: SharedPartnerMember['accessStatus'] = 'pending-email';

    if (partner.email) {
      if (!token || !fileId) {
        setSyncError('Please sign in and connect your primary Drive file first.');
        return;
      }
      setIsSyncing(true);
      try {
        const perm = await shareFileWithPartnerEmail(token, fileId, partner.email);
        permissionId = perm.id;
        accessStatus = 'shared';
      } catch (err) {
        handleDriveError(err);
        setIsSyncing(false);
        return;
      } finally {
        setIsSyncing(false);
      }
    }

    const newMember: SharedPartnerMember = {
      id: createUid('member'),
      name: partner.name,
      email: partner.email || undefined,
      phone: partner.phone || undefined,
      permissionId,
      role: 'editor',
      accessStatus,
      addedAt: new Date().toISOString(),
      addedBy: currentActor.name,
    };

    const updatedData: AppData = {
      ...data,
      settings: {
        ...data.settings,
        sharedPartners: [...(data.settings.sharedPartners ?? []), newMember],
      },
      activityLog: withActivity(
        data,
        'share_access',
        partner.name,
        partner.email
          ? `Granted full Editor access to ${partner.email} on primary Drive file`
          : `Saved contact (${partner.phone}) — waiting for Gmail address to share Drive access`
      ),
    };

    setData(updatedData);

    // Keep Drive file's embedded partner list & activity log updated when owner shares
    if (partner.email && token && fileId) {
      try {
        const updatedMeta = await updateLedgerInDrive(token, fileId, updatedData);
        setData((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            syncMeta: {
              ...prev.settings.syncMeta,
              lastSyncedAt: new Date().toISOString(),
              remoteModifiedTime: updatedMeta.modifiedTime,
            },
          },
        }));
      } catch {
        // Permission was already granted; manual Save will update JSON metadata
      }
    }

    showToast(
      partner.email
        ? `Shared full access with ${partner.name} (${partner.email}).`
        : `Added ${partner.name}. Tap Invite to ask for their Gmail.`
    );
  };

  const handleRemovePartnerAccess = async (member: SharedPartnerMember) => {
    const token = getGoogleAccessToken();
    const fileId = data.settings.syncMeta?.driveFileId;
    setSyncError(null);

    if (member.permissionId && token && fileId) {
      setIsSyncing(true);
      try {
        await revokePartnerAccess(token, fileId, member.permissionId);
      } catch (err) {
        handleDriveError(err);
        setIsSyncing(false);
        return;
      } finally {
        setIsSyncing(false);
      }
    }

    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        sharedPartners: (prev.settings.sharedPartners ?? []).filter(
          (m) => m.id !== member.id
        ),
      },
      activityLog: withActivity(
        prev,
        'revoke_access',
        member.name,
        `Removed shared access${member.email ? ` for ${member.email}` : ''}`
      ),
    }));
    showToast(`Removed access for ${member.name}.`);
  };

  const handleDisconnectFile = () => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        syncMeta: undefined,
      },
    }));
    refreshAccessibleFiles();
    showToast('Disconnected active Drive file. Your local data is still safe.');
  };

  // ---------------------------------------------------------------------------
  // Core Billing CRUD + Automatic Activity Logging
  // ---------------------------------------------------------------------------

  const handleCompleteSetup = (config: {
    businessName: string;
    mode: AccountMode;
    partners: PartnerConfig[];
    openingBalance: number;
    loadDemoData: boolean;
  }) => {
    const nextSettings: AppSettings = {
      ...data.settings,
      businessName: config.businessName,
      mode: config.mode,
      partners: config.partners,
      openingBalance: config.openingBalance,
      activeLocalActor: config.partners[0]?.name || 'Owner',
      setupComplete: true,
    };

    const nextCustomers = config.loadDemoData
      ? createSeedCustomers(config.partners.map((p) => p.name))
      : forceSetupWizard
        ? data.customers
        : [];

    setData({
      settings: nextSettings,
      customers: nextCustomers,
      monthlyArchives: forceSetupWizard ? monthlyArchives : [],
      activityLog: appendActivityLog(
        data.activityLog,
        createActivityEntry(
          { name: config.partners[0]?.name || 'Owner', role: 'local' },
          'update_settings',
          config.businessName,
          `Setup completed (${config.mode === 'partnership' ? 'Partnership' : 'Solo'} mode)`
        )
      ),
    });
    setFilters(DEFAULT_FILTERS);
    setForceSetupWizard(false);
    setActiveTab('overview');
    showToast(`${config.businessName} is ready.`);
  };

  const handleUpdateSettings = (
    nextSettings: AppSettings,
    logReason?: {
      target: string;
      details: string;
      action?: 'update_settings' | 'update_packages' | 'update_partners' | 'update_opening_balance';
    }
  ) => {
    setData((prev) => ({
      ...prev,
      settings: nextSettings,
      activityLog: logReason
        ? withActivity(prev, logReason.action ?? 'update_settings', logReason.target, logReason.details)
        : prev.activityLog,
    }));
    if (nextSettings.mode === 'solo' && filters.partner !== 'all') {
      setFilters((prev) => ({ ...prev, partner: 'all' }));
    }
  };

  const handleOpenAddCustomer = () => {
    setEditingCustomer(null);
    setFormOpen(true);
  };

  const handleEditCustomer = (customer: CustomerRecord) => {
    setEditingCustomer(customer);
    setFormOpen(true);
  };

  const handleSaveCustomer = (
    payload: Omit<CustomerRecord, 'uid' | 'createdAt'>,
    existingUid?: string
  ) => {
    const nowIso = new Date().toISOString();
    if (existingUid) {
      setData((prev) => {
        const before = prev.customers.find((c) => c.uid === existingUid);
        const diff = before ? describeCustomerDiff(before, payload) : 'Updated customer';
        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.uid === existingUid
              ? {
                  ...c,
                  ...payload,
                  lastModifiedBy: currentActor.name,
                  lastModifiedAt: nowIso,
                }
              : c
          ),
          activityLog: withActivity(
            prev,
            'edit_customer',
            `${payload.name} (${payload.connectionId})`,
            diff
          ),
        };
      });
      showToast(`Updated ${payload.name}.`);
    } else {
      const nextRecord: CustomerRecord = {
        ...payload,
        uid: createUid('cust'),
        createdAt: Date.now(),
        lastModifiedBy: currentActor.name,
        lastModifiedAt: nowIso,
      };
      setData((prev) => ({
        ...prev,
        customers: [nextRecord, ...prev.customers],
        activityLog: withActivity(
          prev,
          'add_customer',
          `${payload.name} (${payload.connectionId})`,
          `${payload.packageName || 'No package'} · ${payload.type} · Paid ${formatPKR(payload.paid)} · Pending ${formatPKR(payload.pending)}`
        ),
      }));
      showToast(`Added ${payload.name}.`);
    }
  };

  const handleDeleteCustomer = (uid: string) => {
    const target = data.customers.find((c) => c.uid === uid);
    setData((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.uid !== uid),
      activityLog: target
        ? withActivity(
            prev,
            'delete_customer',
            `${target.name} (${target.connectionId})`,
            `Deleted record (Paid ${formatPKR(target.paid)} · Pending ${formatPKR(target.pending)})`
          )
        : prev.activityLog,
    }));
    showToast(target ? `Deleted ${target.name}.` : 'Customer deleted.');
  };

  const handleRequestMarkPaid = (customer: CustomerRecord) => {
    if (customer.pending <= 0) return;
    setMarkPaidTarget(customer);
  };

  const handleConfirmMarkPaid = (
    customer: CustomerRecord,
    method: PaymentMethod,
    dateTime: string
  ) => {
    if (customer.pending <= 0) {
      setMarkPaidTarget(null);
      return;
    }
    const paidNow = customer.pending;
    const nowIso = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.uid === customer.uid
          ? {
              ...markCustomerAsPaid(
                { ...c, paid: customer.paid, pending: customer.pending },
                method,
                dateTime
              ),
              lastModifiedBy: currentActor.name,
              lastModifiedAt: nowIso,
            }
          : c
      ),
      activityLog: withActivity(
        prev,
        'mark_paid',
        `${customer.name} (${customer.connectionId})`,
        `Pending ${formatPKR(paidNow)} → Paid via ${method}`
      ),
    }));
    setMarkPaidTarget(null);
    showToast(`Marked ${customer.name} paid (${formatPKR(paidNow)} · ${method}).`);
  };

  const handleAddTopUp = (amount: number, dateTime: string, note: string) => {
    const entry: CustomerRecord = {
      uid: createUid('topup'),
      connectionId: 'top-up',
      name: 'Panel Top-Up',
      packageName: '',
      paid: 0,
      pending: 0,
      method: 'Cash',
      collectedBy:
        data.settings.mode === 'partnership'
          ? data.settings.partners[0]?.name ?? ''
          : '',
      type: 'Regular',
      dateTime,
      phone: '',
      note: note || 'Panel recharge',
      topUp: amount,
      createdAt: Date.now(),
      lastModifiedBy: currentActor.name,
      lastModifiedAt: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      customers: [entry, ...prev.customers],
      activityLog: withActivity(
        prev,
        'add_topup',
        'Panel Top-Up',
        `Added ${formatPKR(amount)}${note ? ` · ${note}` : ''}`
      ),
    }));
    showToast(`Added panel top-up of ${formatPKR(amount)}.`);
  };

  const handleQuickFilter = (
    status: StatusFilter,
    method: 'all' | PaymentMethod = 'all',
    partner: string = 'all'
  ) => {
    setFilters({
      search: '',
      status,
      method,
      partner: data.settings.mode === 'partnership' ? partner : 'all',
      sortBy: 'default',
    });
    setActiveTab('customers');
  };

  const handleImportCustomers = (
    records: CustomerRecord[],
    mode: 'merge' | 'replace'
  ) => {
    setData((prev) => ({
      ...prev,
      customers: mode === 'replace' ? records : [...records, ...prev.customers],
      activityLog: withActivity(
        prev,
        'import_data',
        `${records.length} rows`,
        mode === 'replace' ? 'Replaced all existing records via import' : 'Merged imported rows into ledger'
      ),
    }));
    showToast(`Imported ${records.length} rows (${mode === 'replace' ? 'replaced' : 'added'}).`);
    setActiveTab('customers');
  };

  const handleRestoreBackup = (backup: AppData) => {
    setData((prev) => ({
      settings: {
        ...backup.settings,
        billingCycleExpiryDay: backup.settings.billingCycleExpiryDay ?? 9,
        setupComplete: true,
      },
      customers: backup.customers,
      monthlyArchives: Array.isArray(backup.monthlyArchives)
        ? backup.monthlyArchives
        : prev.monthlyArchives ?? [],
      activityLog: appendActivityLog(
        Array.isArray(backup.activityLog) ? backup.activityLog : prev.activityLog,
        createActivityEntry(
          currentActor,
          'restore_backup',
          'JSON Backup',
          `Restored ${backup.customers.length} customer records from backup`
        )
      ),
    }));
    setFilters(DEFAULT_FILTERS);
    showToast(`Restored backup (${backup.customers.length} rows).`);
    setActiveTab('overview');
  };

  const handleCloseMonth = (options: CloseMonthOptions) => {
    const nowIso = new Date().toISOString();
    const archiveSuffix = alreadyArchivedThisCycle
      ? Math.random().toString(36).slice(2, 6)
      : undefined;

    const archive = createMonthlyArchive({
      cycle: currentCycle,
      settings: data.settings,
      customers: data.customers,
      closedBy: currentActor.name,
      closedAt: nowIso,
      archiveIdSuffix: archiveSuffix,
    });

    const nextCustomers = prepareNextMonthCustomers(
      data.customers,
      {
        carryForwardCustomers: options.carryForwardCustomers,
        carryForwardPending: options.carryForwardPending,
      },
      currentActor.name,
      nowIso
    );

    const nextOpeningBalance = options.rollOverOpeningBalance
      ? Math.max(0, archive.closingBalance)
      : data.settings.openingBalance;

    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        openingBalance: nextOpeningBalance,
      },
      customers: nextCustomers,
      monthlyArchives: [archive, ...(prev.monthlyArchives ?? [])],
      activityLog: withActivity(
        prev,
        'close_month',
        `${archive.label} (${archive.startDate} → ${archive.expiryDate})`,
        `Saved ${archive.customers.length} rows · Paid ${formatPKR(archive.summary.totalCollected)} · Pending ${formatPKR(archive.summary.totalPending)} · Next opening ${formatPKR(nextOpeningBalance)}`
      ),
    }));

    setCloseMonthOpen(false);
    setActiveTab('months');
    showToast(`Saved ${archive.label} archive & started next month.`);
  };

  const handleDeleteArchive = (archiveId: string) => {
    const target = monthlyArchives.find((a) => a.id === archiveId);
    setData((prev) => ({
      ...prev,
      monthlyArchives: (prev.monthlyArchives ?? []).filter((a) => a.id !== archiveId),
      activityLog: target
        ? withActivity(
            prev,
            'delete_archive',
            `${target.label} Archive`,
            `Deleted saved month snapshot (${target.customers.length} rows)`
          )
        : prev.activityLog,
    }));
    showToast(target ? `Deleted ${target.label} archive.` : 'Archive deleted.');
  };

  const handleLoadDemoData = () => {
    setData((prev) => ({
      ...prev,
      customers: createSeedCustomers(prev.settings.partners.map((p) => p.name)),
      activityLog: withActivity(
        prev,
        'import_data',
        'Sample Data',
        'Loaded 8 sample customer connections'
      ),
    }));
    showToast('Loaded sample customer records.');
  };

  const handleClearAllCustomers = () => {
    setData((prev) => ({
      ...prev,
      customers: [],
      activityLog: withActivity(
        prev,
        'clear_data',
        'All Customers',
        `Cleared ${prev.customers.length} customer records`
      ),
    }));
    showToast('Cleared all customer records.');
  };

  // First-time setup wizard
  if (!data.settings.setupComplete || forceSetupWizard) {
    return (
      <SetupWizard
        initialBusinessName={data.settings.businessName}
        initialMode={data.settings.mode}
        initialPartners={data.settings.partners}
        initialOpeningBalance={data.settings.openingBalance}
        isGoogleSigningIn={isGoogleSigningIn}
        onGoogleSignIn={handleGoogleSignIn}
        onComplete={handleCompleteSetup}
      />
    );
  }

  const googleSyncCardNode = (
    <GoogleSyncCard
      user={googleUser}
      settings={data.settings}
      isSigningIn={isGoogleSigningIn}
      isSyncing={isSyncing}
      syncError={syncError}
      availableSharedFiles={availableSharedFiles}
      availableOwnedFiles={availableOwnedFiles}
      onSignIn={handleGoogleSignIn}
      onSignOut={handleGoogleSignOut}
      onCreatePrimaryFile={handleCreatePrimaryFile}
      onConnectExistingFile={handleConnectExistingFile}
      onPushToDrive={handlePushToDrive}
      onPullFromDrive={handlePullFromDrive}
      onRefreshFileList={() => refreshAccessibleFiles()}
      onAddPartnerAccess={handleAddPartnerAccess}
      onRemovePartnerAccess={handleRemovePartnerAccess}
      onDisconnectFile={handleDisconnectFile}
      onToast={showToast}
    />
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:fixed md:inset-y-0 md:left-0 bg-white border-r border-slate-200 px-4 py-5 z-30">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className="text-left px-2 mb-6 cursor-pointer"
        >
          <span className="block text-lg font-semibold tracking-tight text-slate-900 truncate">
            {data.settings.businessName}
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            {data.settings.mode === 'partnership' ? 'Partnership' : 'Solo Mode'}
          </span>
        </button>

        <nav aria-label="Main navigation" className="space-y-1 flex-1">
          {DESKTOP_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4">
          <PWAInstallButton variant="compact" />
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="mt-3 pt-4 border-t border-slate-100 px-2 text-left cursor-pointer group"
        >
          <p className="text-[11px] font-medium text-slate-600 truncate group-hover:text-slate-900">
            {googleUser
              ? data.settings.syncMeta?.driveFileId
                ? `Drive synced · ${currentActor.name}`
                : `Google: ${currentActor.name}`
              : `Local · ${currentActor.name}`}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {googleUser ? 'Manage Drive sync' : 'Tap to connect Google'}
          </p>
        </button>
      </aside>

      {/* Mobile Top Bar (h-14 = 56px) */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 bg-white/95 backdrop-blur-md border-b border-slate-200 flex items-center justify-between gap-3">
        <span className="text-base font-semibold tracking-tight text-slate-900 truncate whitespace-nowrap">
          {data.settings.businessName}
        </span>
        <button
          type="button"
          onClick={handleOpenAddCustomer}
          className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 md:pl-60 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 md:py-8">
          {activeTab === 'overview' && (
            <DashboardView
              summary={summary}
              settings={data.settings}
              customers={data.customers}
              currentCycle={currentCycle}
              archivedMonthsCount={monthlyArchives.length}
              onQuickFilter={handleQuickFilter}
              onUpdateOpeningBalance={(val) => {
                const prevVal = data.settings.openingBalance;
                handleUpdateSettings(
                  { ...data.settings, openingBalance: val },
                  {
                    action: 'update_opening_balance',
                    target: 'Opening Balance',
                    details: `${formatPKR(prevVal)} → ${formatPKR(val)}`,
                  }
                );
                showToast(`Opening balance updated to ${formatPKR(val)}.`);
              }}
              onOpenTopUp={() => setTopUpOpen(true)}
              onOpenAddCustomer={handleOpenAddCustomer}
              onEditCustomer={handleEditCustomer}
              onMarkPaid={handleRequestMarkPaid}
              onViewAllCustomers={() => {
                setFilters(DEFAULT_FILTERS);
                setActiveTab('customers');
              }}
              onOpenMonthHistory={() => setActiveTab('months')}
              onOpenCloseMonth={() => setCloseMonthOpen(true)}
            />
          )}

          {activeTab === 'customers' && (
            <CustomersView
              customers={filteredCustomers}
              totalCount={data.customers.length}
              settings={data.settings}
              filters={filters}
              onFiltersChange={setFilters}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              onOpenAdd={handleOpenAddCustomer}
              onEditCustomer={handleEditCustomer}
              onMarkPaid={handleRequestMarkPaid}
            />
          )}

          {activeTab === 'months' && (
            <MonthlyHistoryView
              archives={monthlyArchives}
              currentCycle={currentCycle}
              settings={data.settings}
              onBackToOverview={() => setActiveTab('overview')}
              onOpenCloseMonth={() => setCloseMonthOpen(true)}
              onDeleteArchive={handleDeleteArchive}
              onToast={showToast}
            />
          )}

          {activeTab === 'activity' && (
            <ActivityLogView
              entries={data.activityLog}
              settings={data.settings}
              currentActor={currentActor}
              isGoogleSignedIn={Boolean(googleUser)}
              onChangeLocalActor={(name) => {
                handleUpdateSettings({ ...data.settings, activeLocalActor: name });
                showToast(`Acting as ${name}.`);
              }}
            />
          )}

          {activeTab === 'import' && (
            <ImportExportView
              data={data}
              onImportCustomers={handleImportCustomers}
              onRestoreBackup={handleRestoreBackup}
              onToast={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={data.settings}
              customerCount={data.customers.length}
              googleSyncSection={googleSyncCardNode}
              onUpdateSettings={handleUpdateSettings}
              onLoadDemoData={handleLoadDemoData}
              onClearAllCustomers={handleClearAllCustomers}
              onOpenSetupWizard={() => setForceSetupWizard(true)}
              onOpenMonthHistory={() => setActiveTab('months')}
              onToast={showToast}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (5 single-word tabs, h-16 = 64px; total sticky 120px = 14.2% <= 15% cap) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-16 pb-safe"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                active ? 'text-slate-900 font-semibold' : 'text-slate-500 font-medium'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.25 : 1.75} />
              <span className="text-[10px] mt-1 tracking-tight truncate max-w-full px-0.5">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals / Bottom Sheets */}
      <CustomerFormSheet
        open={formOpen}
        customer={editingCustomer}
        settings={data.settings}
        onClose={() => {
          setFormOpen(false);
          setEditingCustomer(null);
        }}
        onSave={handleSaveCustomer}
        onDelete={handleDeleteCustomer}
        onRequestMarkPaid={handleRequestMarkPaid}
      />

      <MarkPaidModal
        customer={markPaidTarget}
        onClose={() => setMarkPaidTarget(null)}
        onConfirm={handleConfirmMarkPaid}
      />

      <QuickTopUpModal
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        onAddTopUp={handleAddTopUp}
      />

      <CloseMonthModal
        open={closeMonthOpen}
        cycle={currentCycle}
        summary={summary}
        customerCount={data.customers.length}
        alreadyArchivedThisCycle={alreadyArchivedThisCycle}
        onClose={() => setCloseMonthOpen(false)}
        onConfirm={handleCloseMonth}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}

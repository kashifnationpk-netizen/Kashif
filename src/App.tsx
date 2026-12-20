import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  Users,
  History,
  FileSpreadsheet,
  Settings as SettingsIcon,
  Plus,
  Calendar,
  Loader2,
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
  StatusFilter,
  WorkspaceMemberInfo,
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
import { createDefaultReceivingMethods, createSeedCustomers } from './utils/defaults';
import { loadAppData, saveAppData } from './utils/storage';
import {
  consumeGoogleRedirectResult,
  isOfflineError,
  logoutFirebase,
  subscribeAuthState,
  testFirestoreConnection,
} from './services/firebase';
import {
  invitePartnerMember,
  migrateLocalDataToWorkspace,
  removePartnerMember,
  resolveOrCreateWorkspace,
  subscribeWorkspace,
  syncActivityAdd,
  syncArchiveAdd,
  syncArchiveDelete,
  syncCustomerDelete,
  syncCustomersBatch,
  syncCustomerUpsert,
  syncReplaceAllCustomers,
  syncWorkspaceSettings,
  updatePartnerMemberRole,
  type ActiveWorkspaceSession,
} from './services/workspaceSync';
import { AuthScreen } from './components/AuthScreen';
import { SetupWizard } from './components/SetupWizard';
import { DashboardView } from './components/DashboardView';
import { CustomersView } from './components/CustomersView';
import { CustomerFormSheet } from './components/CustomerFormSheet';
import { ImportExportView } from './components/ImportExportView';
import { SettingsView } from './components/SettingsView';
import { ActivityLogView } from './components/ActivityLogView';
import {
  TeamWorkspaceSection,
  type CloudSyncStatus,
} from './components/TeamWorkspaceSection';
import { QuickTopUpModal } from './components/QuickTopUpModal';
import { MarkPaidModal } from './components/MarkPaidModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MonthlyHistoryView } from './components/MonthlyHistoryView';
import { CloseMonthModal, type CloseMonthOptions } from './components/CloseMonthModal';
import { BillShareModal } from './components/BillShareModal';
import { ConfirmDialog } from './components/ConfirmDialog';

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

function isAutostartBypass(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const [data, setData] = useState<AppData>(() => {
    const loaded = loadAppData();
    if (isAutostartBypass() && !loaded.settings.setupComplete) {
      return {
        ...loaded,
        settings: { ...loaded.settings, setupComplete: true },
      };
    }
    return loaded;
  });

  // Preserve a reference to initial local rows so owners can migrate them after sign-in
  const initialLocalDataRef = useRef<AppData>(data);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [filters, setFilters] = useState<CustomerFilterState>(DEFAULT_FILTERS);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<CustomerRecord | null>(null);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [closeMonthOpen, setCloseMonthOpen] = useState(false);
  const [billTarget, setBillTarget] = useState<CustomerRecord | null>(null);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);
  const [forceSetupWizard, setForceSetupWizard] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const exitingAppRef = useRef(false);

  // Firebase Auth & Firestore Shared Workspace state
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [offlineBypass, setOfflineBypass] = useState<boolean>(() => {
    if (isAutostartBypass()) return true;
    try {
      return localStorage.getItem('easy_business_offline_mode') === '1';
    } catch {
      return false;
    }
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [workspaceSession, setWorkspaceSession] = useState<ActiveWorkspaceSession | null>(null);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMemberInfo[]>([]);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('offline');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [cloudCustomerCount, setCloudCustomerCount] = useState(0);
  const [hasLoadedCloudCustomers, setHasLoadedCloudCustomers] = useState(false);
  const settingsSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveAppData(data);
  }, [data]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Keep live navigation state for Android hardware / gesture Back button handler
  const navStateRef = useRef({
    activeTab,
    billTarget,
    formOpen,
    markPaidTarget,
    topUpOpen,
    closeMonthOpen,
    exitDialogOpen,
  });
  navStateRef.current = {
    activeTab,
    billTarget,
    formOpen,
    markPaidTarget,
    topUpOpen,
    closeMonthOpen,
    exitDialogOpen,
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Push one guard entry so the first Back press always triggers popstate inside the app
    const currentState = window.history.state as { easyBusinessGuard?: boolean } | null;
    if (!currentState?.easyBusinessGuard) {
      window.history.pushState({ easyBusinessGuard: true }, '');
    }

    const handlePopState = () => {
      if (exitingAppRef.current) return;
      const s = navStateRef.current;

      if (s.exitDialogOpen) {
        setExitDialogOpen(false);
        window.history.pushState({ easyBusinessGuard: true }, '');
        return;
      }
      if (s.billTarget) {
        setBillTarget(null);
        window.history.pushState({ easyBusinessGuard: true }, '');
        return;
      }
      if (s.markPaidTarget) {
        setMarkPaidTarget(null);
        window.history.pushState({ easyBusinessGuard: true }, '');
        return;
      }
      if (s.topUpOpen) {
        setTopUpOpen(false);
        window.history.pushState({ easyBusinessGuard: true }, '');
        return;
      }
      if (s.closeMonthOpen) {
        setCloseMonthOpen(false);
        window.history.pushState({ easyBusinessGuard: true }, '');
        return;
      }
      if (s.formOpen) {
        setFormOpen(false);
        setEditingCustomer(null);
        window.history.pushState({ easyBusinessGuard: true }, '');
        return;
      }
      if (s.activeTab !== 'overview') {
        setActiveTab('overview');
        window.history.pushState({ easyBusinessGuard: true }, '');
        return;
      }

      // Already on Home (overview) -> ask before closing app
      setExitDialogOpen(true);
      window.history.pushState({ easyBusinessGuard: true }, '');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Listen to Firebase Auth state & resolve shared or personal workspace
  useEffect(() => {
    let unsubWorkspace: (() => void) | null = null;
    let cancelled = false;

    void consumeGoogleRedirectResult();

    const unsubAuth = subscribeAuthState(async (user) => {
      if (unsubWorkspace) {
        unsubWorkspace();
        unsubWorkspace = null;
      }

      if (!user) {
        setAuthUser(null);
        setWorkspaceSession(null);
        setWorkspaceMembers([]);
        setCloudCustomerCount(0);
        setHasLoadedCloudCustomers(false);
        setSyncStatus('offline');
        setSyncMessage(null);
        setAuthReady(true);
        return;
      }

      setAuthUser(user);
      setOfflineBypass(false);
      setShowAuthModal(false);
      setSyncStatus('connecting');
      setSyncMessage(null);
      try {
        localStorage.removeItem('easy_business_offline_mode');
      } catch {
        // Ignore storage errors
      }

      try {
        const reachable = await testFirestoreConnection();
        if (!reachable && !cancelled) {
          setSyncStatus('offline');
          setSyncMessage('You appear offline. Showing locally cached data.');
          setAuthReady(true);
          return;
        }

        const session = await resolveOrCreateWorkspace(user, initialLocalDataRef.current);
        if (cancelled) return;

        setWorkspaceSession(session);
        setSyncStatus('syncing');
        setAuthReady(true);

        // If owner just created a brand-new account, keep workspace usable without wizard wall
        setData((prev) =>
          prev.settings.setupComplete
            ? prev
            : { ...prev, settings: { ...prev.settings, setupComplete: true } }
        );

        unsubWorkspace = subscribeWorkspace(session.workspaceId, {
          onSettings: (remoteSettings, remoteBusinessName) => {
            setData((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                ...remoteSettings,
                businessName: remoteBusinessName || remoteSettings.businessName || prev.settings.businessName,
                receivingMethods: {
                  easypaisa: {
                    ...createDefaultReceivingMethods().easypaisa,
                    ...(remoteSettings.receivingMethods?.easypaisa ?? {}),
                  },
                  jazzcash: {
                    ...createDefaultReceivingMethods().jazzcash,
                    ...(remoteSettings.receivingMethods?.jazzcash ?? {}),
                  },
                  raast: {
                    ...createDefaultReceivingMethods().raast,
                    ...(remoteSettings.receivingMethods?.raast ?? {}),
                  },
                  bank: {
                    ...createDefaultReceivingMethods().bank,
                    ...(remoteSettings.receivingMethods?.bank ?? {}),
                  },
                },
                setupComplete: true,
              },
            }));
            setSyncStatus('synced');
          },
          onCustomers: (remoteCustomers) => {
            setCloudCustomerCount(remoteCustomers.length);
            setHasLoadedCloudCustomers(true);
            // If cloud has data OR this is a partner's shared workspace, reflect cloud as truth
            setData((prev) => {
              if (remoteCustomers.length > 0 || session.isSharedWorkspace) {
                return { ...prev, customers: remoteCustomers };
              }
              return prev;
            });
            setSyncStatus('synced');
          },
          onActivity: (remoteActivity) => {
            setData((prev) => {
              if (remoteActivity.length > 0 || session.isSharedWorkspace) {
                return { ...prev, activityLog: remoteActivity };
              }
              return prev;
            });
          },
          onArchives: (remoteArchives) => {
            setData((prev) => {
              if (remoteArchives.length > 0 || session.isSharedWorkspace) {
                return { ...prev, monthlyArchives: remoteArchives };
              }
              return prev;
            });
          },
          onMembers: (remoteMembers) => {
            setWorkspaceMembers(remoteMembers);
          },
          onError: (msg) => {
            setSyncStatus(isOfflineError(msg) ? 'offline' : 'error');
            setSyncMessage(msg);
          },
        });
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Could not connect to cloud workspace.';
        setSyncStatus(isOfflineError(err) ? 'offline' : 'error');
        setSyncMessage(msg);
        setAuthReady(true);
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubWorkspace) unsubWorkspace();
      if (settingsSyncTimerRef.current) {
        window.clearTimeout(settingsSyncTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string) => setToast(message);

  const isReadOnly = workspaceSession?.role === 'viewer';
  const canSyncCloud = Boolean(workspaceSession) && !isReadOnly;

  const currentActor: ActorInfo = useMemo(() => {
    if (workspaceSession) {
      return {
        name: workspaceSession.displayName,
        email: workspaceSession.email,
        role: workspaceSession.role === 'owner' ? 'owner' : 'partner',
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
  }, [workspaceSession, data.settings]);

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

  const runCloudTask = (task: Promise<unknown>, fallbackError = 'Cloud sync failed.') => {
    if (!canSyncCloud) return;
    setSyncStatus('syncing');
    task
      .then(() => {
        setSyncStatus('synced');
        setSyncMessage(null);
      })
      .catch((err) => {
        setSyncStatus(isOfflineError(err) ? 'offline' : 'error');
        setSyncMessage(err instanceof Error ? err.message : fallbackError);
      });
  };

  const withActivity = (
    prev: AppData,
    action: ActivityAction,
    target: string,
    details: string
  ) => {
    const entry = createActivityEntry(currentActor, action, target, details);
    if (workspaceSession && !isReadOnly) {
      runCloudTask(syncActivityAdd(workspaceSession.workspaceId, entry));
    }
    return appendActivityLog(prev.activityLog, entry);
  };

  const scheduleCloudSettingsSync = (nextSettings: AppSettings) => {
    if (!workspaceSession || isReadOnly) return;
    if (settingsSyncTimerRef.current) {
      window.clearTimeout(settingsSyncTimerRef.current);
    }
    settingsSyncTimerRef.current = window.setTimeout(() => {
      runCloudTask(syncWorkspaceSettings(workspaceSession.workspaceId, nextSettings));
    }, 350);
  };

  // ---------------------------------------------------------------------------
  // Auth & Team Workspace Handlers
  // ---------------------------------------------------------------------------

  const handleContinueOffline = () => {
    setOfflineBypass(true);
    setShowAuthModal(false);
    try {
      localStorage.setItem('easy_business_offline_mode', '1');
    } catch {
      // Ignore storage errors
    }
    showToast('Working offline on this device.');
  };

  const handleSignOut = async () => {
    await logoutFirebase();
    setOfflineBypass(false);
    setShowAuthModal(false);
    setWorkspaceSession(null);
    setWorkspaceMembers([]);
    try {
      localStorage.removeItem('easy_business_offline_mode');
    } catch {
      // Ignore
    }
    showToast('Signed out of Easy Business.');
  };

  const handleInvitePartner = async (
    name: string,
    email: string,
    role: 'editor' | 'viewer'
  ) => {
    if (!workspaceSession || workspaceSession.role !== 'owner') {
      throw new Error('Only the workspace owner can invite partners.');
    }
    await invitePartnerMember({
      workspaceId: workspaceSession.workspaceId,
      businessName: data.settings.businessName || 'Easy Business',
      ownerId: workspaceSession.ownerId,
      ownerEmail: workspaceSession.ownerEmail,
      addedByName: currentActor.name,
      partnerName: name,
      partnerEmail: email,
      role,
    });
    const entry = createActivityEntry(
      currentActor,
      'share_access',
      name || email,
      `Granted ${role} access to ${email.trim().toLowerCase()}`
    );
    setData((prev) => ({
      ...prev,
      activityLog: appendActivityLog(prev.activityLog, entry),
    }));
    runCloudTask(syncActivityAdd(workspaceSession.workspaceId, entry));
    showToast(`Added ${email.trim().toLowerCase()} as ${role}.`);
  };

  const handleUpdateMemberRole = async (
    member: WorkspaceMemberInfo,
    role: 'editor' | 'viewer'
  ) => {
    if (!workspaceSession || workspaceSession.role !== 'owner') return;
    await updatePartnerMemberRole({
      workspaceId: workspaceSession.workspaceId,
      partnerEmail: member.email,
      partnerName: member.name,
      role,
      businessName: data.settings.businessName || 'Easy Business',
      ownerId: workspaceSession.ownerId,
      ownerEmail: workspaceSession.ownerEmail,
    });
    showToast(`Updated ${member.name} to ${role}.`);
  };

  const handleRemoveMember = async (member: WorkspaceMemberInfo) => {
    if (!workspaceSession || workspaceSession.role !== 'owner') return;
    await removePartnerMember(workspaceSession.workspaceId, member.email);
    const entry = createActivityEntry(
      currentActor,
      'revoke_access',
      member.name,
      `Removed workspace access for ${member.email}`
    );
    setData((prev) => ({
      ...prev,
      activityLog: appendActivityLog(prev.activityLog, entry),
    }));
    runCloudTask(syncActivityAdd(workspaceSession.workspaceId, entry));
    showToast(`Removed access for ${member.name}.`);
  };

  const handleMigrateLocalToCloud = async () => {
    if (!workspaceSession || workspaceSession.role !== 'owner') return;
    setSyncStatus('syncing');
    const count = await migrateLocalDataToWorkspace(workspaceSession.workspaceId, data);
    setCloudCustomerCount(count);
    setSyncStatus('synced');
    showToast(`Uploaded ${count} local rows to cloud.`);
  };

  // ---------------------------------------------------------------------------
  // Bill Share Modal Handler (PDF & Image + WhatsApp)
  // ---------------------------------------------------------------------------

  const handleOpenBill = (customer: CustomerRecord) => {
    setBillTarget(customer);
  };

  const handleConfirmExit = () => {
    exitingAppRef.current = true;
    setExitDialogOpen(false);
    try {
      window.close();
    } catch {
      // Ignore if browser blocks window.close()
    }
    window.history.go(-2);
  };

  // ---------------------------------------------------------------------------
  // Core Billing CRUD + Automatic Activity Logging & Cloud Sync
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
          currentActor,
          'update_settings',
          config.businessName,
          `Setup completed (${config.mode === 'partnership' ? 'Partnership' : 'Solo'} mode)`
        )
      ),
    });

    if (workspaceSession && !isReadOnly) {
      scheduleCloudSettingsSync(nextSettings);
      if (config.loadDemoData) {
        runCloudTask(
          syncReplaceAllCustomers(
            workspaceSession.workspaceId,
            data.customers.map((c) => c.uid),
            nextCustomers
          )
        );
      }
    }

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
    if (isReadOnly) {
      showToast('View-only partner access cannot modify settings.');
      return;
    }
    setData((prev) => ({
      ...prev,
      settings: nextSettings,
      activityLog: logReason
        ? withActivity(prev, logReason.action ?? 'update_settings', logReason.target, logReason.details)
        : prev.activityLog,
    }));
    scheduleCloudSettingsSync(nextSettings);
    if (nextSettings.mode === 'solo' && filters.partner !== 'all') {
      setFilters((prev) => ({ ...prev, partner: 'all' }));
    }
  };

  const handleOpenAddCustomer = () => {
    if (isReadOnly) {
      showToast('View-only access cannot add customers.');
      return;
    }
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
    if (isReadOnly) return;
    const nowIso = new Date().toISOString();
    if (existingUid) {
      const existing = data.customers.find((c) => c.uid === existingUid);
      const updatedRecord: CustomerRecord = {
        ...(existing ?? { uid: existingUid, createdAt: Date.now() }),
        ...payload,
        uid: existingUid,
        createdAt: existing?.createdAt ?? Date.now(),
        lastModifiedBy: currentActor.name,
        lastModifiedAt: nowIso,
      };
      setData((prev) => {
        const before = prev.customers.find((c) => c.uid === existingUid);
        const diff = before ? describeCustomerDiff(before, payload) : 'Updated customer';
        return {
          ...prev,
          customers: prev.customers.map((c) => (c.uid === existingUid ? updatedRecord : c)),
          activityLog: withActivity(
            prev,
            'edit_customer',
            `${payload.name} (${payload.connectionId})`,
            diff
          ),
        };
      });
      if (workspaceSession) {
        runCloudTask(syncCustomerUpsert(workspaceSession.workspaceId, updatedRecord));
      }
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
      if (workspaceSession) {
        runCloudTask(syncCustomerUpsert(workspaceSession.workspaceId, nextRecord));
      }
      showToast(`Added ${payload.name}.`);
    }
  };

  const handleDeleteCustomer = (uid: string) => {
    if (isReadOnly) return;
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
    if (workspaceSession) {
      runCloudTask(syncCustomerDelete(workspaceSession.workspaceId, uid));
    }
    showToast(target ? `Deleted ${target.name}.` : 'Customer deleted.');
  };

  const handleRequestMarkPaid = (customer: CustomerRecord) => {
    if (isReadOnly || customer.pending <= 0) return;
    setMarkPaidTarget(customer);
  };

  const handleConfirmMarkPaid = (
    customer: CustomerRecord,
    method: PaymentMethod,
    dateTime: string
  ) => {
    if (isReadOnly || customer.pending <= 0) {
      setMarkPaidTarget(null);
      return;
    }
    const paidNow = customer.pending;
    const nowIso = new Date().toISOString();
    const updatedRecord: CustomerRecord = {
      ...markCustomerAsPaid(
        { ...customer, paid: customer.paid, pending: customer.pending },
        method,
        dateTime
      ),
      lastModifiedBy: currentActor.name,
      lastModifiedAt: nowIso,
    };
    setData((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.uid === customer.uid ? updatedRecord : c)),
      activityLog: withActivity(
        prev,
        'mark_paid',
        `${customer.name} (${customer.connectionId})`,
        `Pending ${formatPKR(paidNow)} → Paid via ${method}`
      ),
    }));
    if (workspaceSession) {
      runCloudTask(syncCustomerUpsert(workspaceSession.workspaceId, updatedRecord));
    }
    setMarkPaidTarget(null);
    showToast(`Marked ${customer.name} paid (${formatPKR(paidNow)} · ${method}).`);
  };

  const handleAddTopUp = (amount: number, dateTime: string, note: string) => {
    if (isReadOnly) return;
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
    if (workspaceSession) {
      runCloudTask(syncCustomerUpsert(workspaceSession.workspaceId, entry));
    }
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
    if (isReadOnly) {
      showToast('View-only access cannot import records.');
      return;
    }
    const existingUids = data.customers.map((c) => c.uid);
    const nextCustomers = mode === 'replace' ? records : [...records, ...data.customers];
    setData((prev) => ({
      ...prev,
      customers: nextCustomers,
      activityLog: withActivity(
        prev,
        'import_data',
        `${records.length} rows`,
        mode === 'replace' ? 'Replaced all existing records via import' : 'Merged imported rows into ledger'
      ),
    }));
    if (workspaceSession) {
      runCloudTask(
        mode === 'replace'
          ? syncReplaceAllCustomers(workspaceSession.workspaceId, existingUids, records)
          : syncCustomersBatch(workspaceSession.workspaceId, records)
      );
    }
    showToast(`Imported ${records.length} rows (${mode === 'replace' ? 'replaced' : 'added'}).`);
    setActiveTab('customers');
  };

  const handleRestoreBackup = (backup: AppData) => {
    if (isReadOnly) {
      showToast('View-only access cannot restore backups.');
      return;
    }
    const existingUids = data.customers.map((c) => c.uid);
    const nextSettings: AppSettings = {
      ...backup.settings,
      billingCycleExpiryDay: backup.settings.billingCycleExpiryDay ?? 9,
      receivingMethods: {
        easypaisa: {
          ...createDefaultReceivingMethods().easypaisa,
          ...(backup.settings.receivingMethods?.easypaisa ?? {}),
        },
        jazzcash: {
          ...createDefaultReceivingMethods().jazzcash,
          ...(backup.settings.receivingMethods?.jazzcash ?? {}),
        },
        raast: {
          ...createDefaultReceivingMethods().raast,
          ...(backup.settings.receivingMethods?.raast ?? {}),
        },
        bank: {
          ...createDefaultReceivingMethods().bank,
          ...(backup.settings.receivingMethods?.bank ?? {}),
        },
      },
      setupComplete: true,
    };
    const nextArchives = Array.isArray(backup.monthlyArchives)
      ? backup.monthlyArchives
      : monthlyArchives;

    setData((prev) => ({
      settings: nextSettings,
      customers: backup.customers,
      monthlyArchives: nextArchives,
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
    if (workspaceSession) {
      runCloudTask(
        Promise.all([
          syncWorkspaceSettings(workspaceSession.workspaceId, nextSettings),
          syncReplaceAllCustomers(workspaceSession.workspaceId, existingUids, backup.customers),
        ])
      );
    }
    setFilters(DEFAULT_FILTERS);
    showToast(`Restored backup (${backup.customers.length} rows).`);
    setActiveTab('overview');
  };

  const handleCloseMonth = (options: CloseMonthOptions) => {
    if (isReadOnly) return;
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

    const nextSettings: AppSettings = {
      ...data.settings,
      openingBalance: nextOpeningBalance,
    };

    const existingUids = data.customers.map((c) => c.uid);

    setData((prev) => ({
      ...prev,
      settings: nextSettings,
      customers: nextCustomers,
      monthlyArchives: [archive, ...(prev.monthlyArchives ?? [])],
      activityLog: withActivity(
        prev,
        'close_month',
        `${archive.label} (${archive.startDate} → ${archive.expiryDate})`,
        `Saved ${archive.customers.length} rows · Paid ${formatPKR(archive.summary.totalCollected)} · Pending ${formatPKR(archive.summary.totalPending)} · Next opening ${formatPKR(nextOpeningBalance)}`
      ),
    }));

    if (workspaceSession) {
      runCloudTask(
        Promise.all([
          syncArchiveAdd(workspaceSession.workspaceId, archive),
          syncWorkspaceSettings(workspaceSession.workspaceId, nextSettings),
          syncReplaceAllCustomers(workspaceSession.workspaceId, existingUids, nextCustomers),
        ])
      );
    }

    setCloseMonthOpen(false);
    setActiveTab('months');
    showToast(`Saved ${archive.label} archive & started next month.`);
  };

  const handleDeleteArchive = (archiveId: string) => {
    if (isReadOnly) return;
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
    if (workspaceSession && workspaceSession.role === 'owner') {
      runCloudTask(syncArchiveDelete(workspaceSession.workspaceId, archiveId));
    }
    showToast(target ? `Deleted ${target.label} archive.` : 'Archive deleted.');
  };

  const handleLoadDemoData = () => {
    if (isReadOnly) return;
    const existingUids = data.customers.map((c) => c.uid);
    const seed = createSeedCustomers(data.settings.partners.map((p) => p.name));
    setData((prev) => ({
      ...prev,
      customers: seed,
      activityLog: withActivity(
        prev,
        'import_data',
        'Sample Data',
        'Loaded 8 sample customer connections'
      ),
    }));
    if (workspaceSession) {
      runCloudTask(syncReplaceAllCustomers(workspaceSession.workspaceId, existingUids, seed));
    }
    showToast('Loaded sample customer records.');
  };

  const handleClearAllCustomers = () => {
    if (isReadOnly) return;
    const existingUids = data.customers.map((c) => c.uid);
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
    if (workspaceSession) {
      runCloudTask(syncReplaceAllCustomers(workspaceSession.workspaceId, existingUids, []));
    }
    showToast('Cleared all customer records.');
  };

  // Loading state while checking auth / resolving workspace
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-slate-900 mb-3" />
        <p className="text-sm font-medium text-slate-700">Loading Easy Business...</p>
      </div>
    );
  }

  // First open / logged-out Auth Screen (Email Login + Sign Up + Offline Fallback)
  if ((!authUser && !offlineBypass) || showAuthModal) {
    return (
      <AuthScreen
        onContinueOffline={handleContinueOffline}
        existingCustomerCount={data.customers.length}
      />
    );
  }

  // Optional First-Time Setup Wizard
  if (!data.settings.setupComplete || forceSetupWizard) {
    return (
      <SetupWizard
        initialBusinessName={data.settings.businessName || 'Easy Business'}
        initialMode={data.settings.mode}
        initialPartners={data.settings.partners}
        initialOpeningBalance={data.settings.openingBalance}
        onComplete={handleCompleteSetup}
      />
    );
  }

  const displayBrandName = data.settings.businessName.trim() || 'Easy Business';

  const teamWorkspaceNode = (
    <TeamWorkspaceSection
      session={workspaceSession}
      syncStatus={syncStatus}
      syncMessage={syncMessage}
      members={workspaceMembers}
      localCustomerCount={data.customers.length}
      cloudCustomerCount={hasLoadedCloudCustomers ? cloudCustomerCount : data.customers.length}
      onOpenAuth={() => setShowAuthModal(true)}
      onSignOut={() => void handleSignOut()}
      onInvitePartner={handleInvitePartner}
      onUpdateMemberRole={handleUpdateMemberRole}
      onRemoveMember={handleRemoveMember}
      onMigrateLocalToCloud={handleMigrateLocalToCloud}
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
            {displayBrandName}
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            Easy Business · {data.settings.mode === 'partnership' ? 'Partnership' : 'Solo'}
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
            {workspaceSession
              ? `${syncStatus === 'synced' ? 'Synced' : 'Cloud'} · ${currentActor.name}`
              : `Offline · ${currentActor.name}`}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {workspaceSession
              ? workspaceSession.isSharedWorkspace
                ? `Shared (${workspaceSession.role})`
                : 'Manage team & sync'
              : 'Tap to sign in'}
          </p>
        </button>
      </aside>

      {/* Mobile Top Bar with Android edge-to-edge safe-area top inset */}
      <header className="md:hidden sticky top-0 z-30 pt-safe bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-base font-semibold tracking-tight text-slate-900 truncate whitespace-nowrap">
              {displayBrandName}
            </span>
          </div>
          {!isReadOnly && (
            <button
              type="button"
              onClick={handleOpenAddCustomer}
              className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area with Android safe-area bottom clearance */}
      <main className="flex-1 md:pl-60 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-main-safe md:py-8">
          {isReadOnly && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-medium text-sky-800">
              You are viewing a shared workspace in read-only mode.
            </div>
          )}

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
              readOnly={isReadOnly}
              onFiltersChange={setFilters}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              onOpenAdd={handleOpenAddCustomer}
              onEditCustomer={handleEditCustomer}
              onMarkPaid={handleRequestMarkPaid}
              onGeneratePdf={handleOpenBill}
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
              isGoogleSignedIn={Boolean(workspaceSession)}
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
              teamWorkspaceSection={teamWorkspaceNode}
              readOnly={isReadOnly}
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

      {/* Mobile Fixed Bottom Tab Bar with Android system nav safe-area padding */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 min-h-[4rem] pt-1.5 pb-safe-nav"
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
        readOnly={isReadOnly}
        onClose={() => {
          setFormOpen(false);
          setEditingCustomer(null);
        }}
        onSave={handleSaveCustomer}
        onDelete={handleDeleteCustomer}
        onRequestMarkPaid={handleRequestMarkPaid}
        onGeneratePdf={handleOpenBill}
      />

      <BillShareModal
        customer={billTarget}
        settings={data.settings}
        cycle={currentCycle}
        onClose={() => setBillTarget(null)}
        onToast={showToast}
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

      <ConfirmDialog
        open={exitDialogOpen}
        title="Kya aap app band karna chahte hain?"
        description="App band karne ke liye Yes dabayein, ya wapas Home screen par rehne ke liye Cancel."
        confirmLabel="Yes"
        cancelLabel="Cancel"
        onCancel={() => setExitDialogOpen(false)}
        onConfirm={handleConfirmExit}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[calc(4.25rem+env(safe-area-inset-top,0px))] md:top-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg whitespace-nowrap pointer-events-none"
        >
          {toast}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}

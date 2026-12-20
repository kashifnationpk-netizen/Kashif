export type AccountMode = 'solo' | 'partnership';

export type PaymentMethod = 'Easypaisa' | 'JazzCash' | 'Raast' | 'Cash';

export type CustomerType = 'Regular' | 'New' | 'Change' | 'Free';

export interface PackageConfig {
  id: string;
  name: string;
  buyCost: number;
}

export interface PartnerConfig {
  id: string;
  name: string;
}

export interface ActorInfo {
  name: string;
  email?: string;
  role: 'owner' | 'partner' | 'local';
}

export interface SharedPartnerMember {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  permissionId?: string;
  role: 'editor';
  accessStatus: 'shared' | 'pending-email';
  addedAt: string;
  addedBy: string;
}

export type ActivityAction =
  | 'add_customer'
  | 'edit_customer'
  | 'mark_paid'
  | 'delete_customer'
  | 'add_topup'
  | 'update_opening_balance'
  | 'update_settings'
  | 'update_packages'
  | 'update_partners'
  | 'import_data'
  | 'clear_data'
  | 'restore_backup'
  | 'share_access'
  | 'revoke_access'
  | 'sync_push'
  | 'sync_pull'
  | 'close_month'
  | 'delete_archive';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorEmail?: string;
  actorRole: ActorInfo['role'];
  action: ActivityAction;
  target: string;
  details: string;
}

export interface CustomerRecord {
  uid: string;
  connectionId: string;
  name: string;
  packageName: string;
  paid: number;
  pending: number;
  method: PaymentMethod | '';
  collectedBy: string;
  type: CustomerType;
  dateTime: string;
  phone: string;
  note: string;
  topUp: number;
  createdAt: number;
  lastModifiedBy?: string;
  lastModifiedAt?: string;
  locationAddress?: string;
  locationLat?: number;
  locationLng?: number;
  paymentScreenshot?: string;
  paymentScreenshotName?: string;
}

export interface ReceivingMethodAccount {
  enabled: boolean;
  accountTitle: string;
  accountNumber: string;
  bankName?: string;
  qrImage?: string;
}

export interface ReceivingMethodsConfig {
  easypaisa: ReceivingMethodAccount;
  jazzcash: ReceivingMethodAccount;
  raast: ReceivingMethodAccount;
  bank: ReceivingMethodAccount;
}

export interface WorkspaceMemberInfo {
  email: string;
  name: string;
  role: 'editor' | 'viewer';
  addedBy: string;
  addedAt: string;
}

export interface SyncMeta {
  driveFileId?: string;
  driveFileName?: string;
  primaryOwnerEmail?: string;
  primaryOwnerName?: string;
  lastSyncedAt?: string;
  remoteModifiedTime?: string;
}

export interface AppSettings {
  businessName: string;
  mode: AccountMode;
  partners: PartnerConfig[];
  packages: PackageConfig[];
  openingBalance: number;
  setupComplete: boolean;
  billingCycleExpiryDay?: number;
  activeLocalActor?: string;
  sharedPartners?: SharedPartnerMember[];
  receivingMethods?: ReceivingMethodsConfig;
  syncMeta?: SyncMeta;
}

export interface MonthlyArchiveRecord {
  id: string;
  label: string;
  year: number;
  monthIndex: number; // 0-based (0 = Jan ... 11 = Dec) of expiry month
  startDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  closedAt: string; // ISO timestamp
  closedBy: string;
  mode: AccountMode;
  openingBalance: number;
  closingBalance: number;
  summary: DashboardSummary;
  customers: CustomerRecord[];
}

export interface AppData {
  settings: AppSettings;
  customers: CustomerRecord[];
  activityLog: ActivityLogEntry[];
  monthlyArchives?: MonthlyArchiveRecord[];
}

export type ActiveTab = 'overview' | 'customers' | 'months' | 'activity' | 'import' | 'settings';

export type StatusFilter = 'all' | 'Paid' | 'Pending' | 'New' | 'Change' | 'Free';

export interface CustomerFilterState {
  search: string;
  status: StatusFilter;
  method: 'all' | PaymentMethod | 'none';
  partner: 'all' | string;
  sortBy: 'default' | 'name' | 'pending-desc' | 'paid-desc' | 'id';
}

export interface BucketSummary {
  count: number;
  amount: number;
}

export interface PartnerSummary {
  name: string;
  usersCount: number;
  collected: number;
  pending: number;
}

export interface DashboardSummary {
  totalUsers: number;
  totalCollected: number;
  totalPending: number;
  billing: {
    paid: BucketSummary;
    pending: BucketSummary;
    new: BucketSummary;
    change: BucketSummary;
    free: BucketSummary;
  };
  methods: Record<PaymentMethod, BucketSummary>;
  partners: PartnerSummary[];
  panel: {
    openingBalance: number;
    totalTopUp: number;
    usedBuyCost: number;
    currentBalance: number;
  };
}

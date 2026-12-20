import type {
  AppData,
  AppSettings,
  CustomerRecord,
  CustomerType,
  PackageConfig,
  PartnerConfig,
  PaymentMethod,
  ReceivingMethodsConfig,
} from '../types/billing';

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Easypaisa',
  'JazzCash',
  'Raast',
  'Cash',
];

export const CUSTOMER_TYPES: CustomerType[] = [
  'Regular',
  'New',
  'Change',
  'Free',
];

export const DEFAULT_PACKAGES: PackageConfig[] = [
  { id: 'pkg-eco-10', name: 'Eco-10', buyCost: 798 },
  { id: 'pkg-super-10', name: 'Super-10', buyCost: 963 },
  { id: 'pkg-super-15', name: 'Super-15', buyCost: 1018 },
  { id: 'pkg-super-20', name: 'Super-20', buyCost: 1156 },
  { id: 'pkg-super-25', name: 'Super-25', buyCost: 1403 },
  { id: 'pkg-super-30', name: 'Super-30', buyCost: 1974 },
  { id: 'pkg-super-40', name: 'Super-40', buyCost: 2237 },
  { id: 'pkg-super-50', name: 'Super-50', buyCost: 2800 },
];

export const DEFAULT_PARTNERS: PartnerConfig[] = [
  { id: 'partner-1', name: 'Kashif' },
  { id: 'partner-2', name: 'Mazhar' },
];

export const DEFAULT_OPENING_BALANCE = 169000;

export function createDefaultReceivingMethods(): ReceivingMethodsConfig {
  return {
    easypaisa: {
      enabled: false,
      accountTitle: '',
      accountNumber: '',
    },
    jazzcash: {
      enabled: false,
      accountTitle: '',
      accountNumber: '',
    },
    raast: {
      enabled: false,
      accountTitle: '',
      accountNumber: '',
    },
    bank: {
      enabled: false,
      bankName: '',
      accountTitle: '',
      accountNumber: '',
    },
  };
}

export function createDefaultSettings(): AppSettings {
  return {
    businessName: 'Easy Business',
    mode: 'partnership',
    partners: DEFAULT_PARTNERS.map((p) => ({ ...p })),
    packages: DEFAULT_PACKAGES.map((p) => ({ ...p })),
    openingBalance: DEFAULT_OPENING_BALANCE,
    billingCycleExpiryDay: 9,
    receivingMethods: createDefaultReceivingMethods(),
    setupComplete: false,
  };
}

export function createSeedCustomers(partnerNames: string[]): CustomerRecord[] {
  const p1 = partnerNames[0] || 'Kashif';
  const p2 = partnerNames[1] || p1;

  return [
    {
      uid: 'seed-1',
      connectionId: 'kashif-home',
      name: 'Kashif Office',
      packageName: 'Super-25',
      paid: 0,
      pending: 0,
      method: '',
      collectedBy: p1,
      type: 'Free',
      dateTime: '1/10.9am K',
      phone: '03091756055',
      note: 'Main router line',
      topUp: 0,
      createdAt: 1760155200000,
    },
    {
      uid: 'seed-2',
      connectionId: '1-bl',
      name: 'Muhammad Bilal',
      packageName: 'Super-20',
      paid: 2000,
      pending: 0,
      method: 'Easypaisa',
      collectedBy: p1,
      type: 'Regular',
      dateTime: '2/10.11am E',
      phone: '03001234501',
      note: 'Bazar lane',
      topUp: 0,
      createdAt: 1760158800000,
    },
    {
      uid: 'seed-3',
      connectionId: '2-bs',
      name: 'Bashir Ahmed',
      packageName: 'Eco-10',
      paid: 1500,
      pending: 0,
      method: 'JazzCash',
      collectedBy: p2,
      type: 'Regular',
      dateTime: '3/10.10am J',
      phone: '03017654321',
      note: 'Paid on time',
      topUp: 0,
      createdAt: 1760162400000,
    },
    {
      uid: 'seed-4',
      connectionId: '3-mn',
      name: 'Imran Siddiqui',
      packageName: 'Super-15',
      paid: 0,
      pending: 1800,
      method: '',
      collectedBy: p2,
      type: 'Regular',
      dateTime: '4/10.4pm C',
      phone: '03125558899',
      note: 'Promised Friday',
      topUp: 0,
      createdAt: 1760166000000,
    },
    {
      uid: 'seed-5',
      connectionId: '4-sh',
      name: 'Shahid Mehmood',
      packageName: 'Super-30',
      paid: 2800,
      pending: 0,
      method: 'Raast',
      collectedBy: p1,
      type: 'New',
      dateTime: '5/10.2pm R',
      phone: '03339876543',
      note: 'New fiber install',
      topUp: 50000,
      createdAt: 1760169600000,
    },
    {
      uid: 'seed-6',
      connectionId: '5-as',
      name: 'Aslam Pervaiz',
      packageName: 'Super-40',
      paid: 1500,
      pending: 1700,
      method: 'Easypaisa',
      collectedBy: p1,
      type: 'Change',
      dateTime: '6/10.6pm E',
      phone: '03452223344',
      note: 'Upgraded from Super-20',
      topUp: 0,
      createdAt: 1760173200000,
    },
    {
      uid: 'seed-7',
      connectionId: '6-zr',
      name: 'Zahid Rasool',
      packageName: 'Super-10',
      paid: 1650,
      pending: 0,
      method: 'Cash',
      collectedBy: p2,
      type: 'Regular',
      dateTime: '7/10.8pm C',
      phone: '03214445566',
      note: '',
      topUp: 0,
      createdAt: 1760176800000,
    },
    {
      uid: 'seed-8',
      connectionId: '7-fr',
      name: 'Farhan Malik',
      packageName: 'Super-50',
      paid: 4200,
      pending: 0,
      method: 'Raast',
      collectedBy: p2,
      type: 'New',
      dateTime: '8/10.9am R',
      phone: '03049991122',
      note: 'Office connection',
      topUp: 0,
      createdAt: 1760180400000,
    },
  ];
}

export function createInitialAppData(): AppData {
  const settings = createDefaultSettings();
  return {
    settings: {
      ...settings,
      activeLocalActor: settings.partners[0]?.name || 'Owner',
      sharedPartners: [],
    },
    customers: createSeedCustomers(settings.partners.map((p) => p.name)),
    activityLog: [],
    monthlyArchives: [],
  };
}

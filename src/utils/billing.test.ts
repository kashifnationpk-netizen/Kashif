import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBuyCost,
  computeDashboardSummary,
  filterCustomers,
  generateCsv,
  getCallHref,
  getDisplayPaymentMethod,
  getWhatsAppHref,
  markCustomerAsPaid,
  parseCsvOrTsv,
} from './billing';
import { createDefaultSettings, DEFAULT_PACKAGES } from './defaults';
import type { CustomerRecord } from '../types/billing';

test('calculateBuyCost matches every default package and sets Free to 0', () => {
  assert.equal(calculateBuyCost('Eco-10', 'Regular', DEFAULT_PACKAGES), 798);
  assert.equal(calculateBuyCost('Super-10', 'New', DEFAULT_PACKAGES), 963);
  assert.equal(calculateBuyCost('Super-15', 'Change', DEFAULT_PACKAGES), 1018);
  assert.equal(calculateBuyCost('Super-20', 'Regular', DEFAULT_PACKAGES), 1156);
  assert.equal(calculateBuyCost('Super-25', 'Regular', DEFAULT_PACKAGES), 1403);
  assert.equal(calculateBuyCost('Super-30', 'Regular', DEFAULT_PACKAGES), 1974);
  assert.equal(calculateBuyCost('Super-40', 'Regular', DEFAULT_PACKAGES), 2237);
  assert.equal(calculateBuyCost('Super-50', 'Regular', DEFAULT_PACKAGES), 2800);
  // Free always 0
  assert.equal(calculateBuyCost('Super-50', 'Free', DEFAULT_PACKAGES), 0);
  // Unknown package
  assert.equal(calculateBuyCost('Unknown-99', 'Regular', DEFAULT_PACKAGES), 0);
});

test('computeDashboardSummary calculates billing, methods, partners, and panel balance accurately', () => {
  const settings = createDefaultSettings();
  settings.openingBalance = 169000;
  settings.mode = 'partnership';

  const records: CustomerRecord[] = [
    {
      uid: '1',
      connectionId: '1-bl',
      name: 'Ali',
      packageName: 'Super-20', // 1156
      paid: 2000,
      pending: 0,
      method: 'Easypaisa',
      collectedBy: 'Kashif',
      type: 'Regular',
      dateTime: '1/10.9am',
      phone: '03001112233',
      note: '',
      topUp: 10000,
      createdAt: 1,
    },
    {
      uid: '2',
      connectionId: '2-bs',
      name: 'Sara',
      packageName: 'Super-30', // 1974
      paid: 0,
      pending: 2500,
      method: 'JazzCash',
      collectedBy: 'Mazhar',
      type: 'New',
      dateTime: '2/10.10am',
      phone: '03019998877',
      note: '',
      topUp: 0,
      createdAt: 2,
    },
    {
      uid: '3',
      connectionId: '3-fr',
      name: 'Office',
      packageName: 'Super-50', // Free -> 0
      paid: 0,
      pending: 0,
      method: 'Cash',
      collectedBy: 'Kashif',
      type: 'Free',
      dateTime: '3/10.11am',
      phone: '03091756055',
      note: '',
      topUp: 0,
      createdAt: 3,
    },
  ];

  const summary = computeDashboardSummary(records, settings);
  assert.equal(summary.totalUsers, 3);
  assert.equal(summary.totalCollected, 2000);
  assert.equal(summary.totalPending, 2500);
  assert.equal(summary.billing.paid.count, 1);
  assert.equal(summary.billing.paid.amount, 2000);
  assert.equal(summary.billing.pending.count, 1);
  assert.equal(summary.billing.pending.amount, 2500);
  assert.equal(summary.billing.new.count, 1);
  assert.equal(summary.billing.new.amount, 2500);
  assert.equal(summary.billing.free.count, 1);
  assert.equal(summary.methods.Easypaisa.amount, 2000);
  assert.equal(summary.methods.JazzCash.amount, 0);

  const kashif = summary.partners.find((p) => p.name === 'Kashif');
  const mazhar = summary.partners.find((p) => p.name === 'Mazhar');
  assert.equal(kashif?.collected, 2000);
  assert.equal(kashif?.pending, 0);
  assert.equal(mazhar?.collected, 0);
  assert.equal(mazhar?.pending, 2500);

  // Used Buy Cost = 1156 + 1974 + 0 = 3130
  assert.equal(summary.panel.usedBuyCost, 3130);
  assert.equal(summary.panel.totalTopUp, 10000);
  assert.equal(summary.panel.currentBalance, 169000 + 10000 - 3130);
});

test('phone and WhatsApp helpers preserve leading zero for display and normalize 92 for wa.me', () => {
  assert.equal(getCallHref('03091756055'), 'tel:03091756055');
  assert.equal(getWhatsAppHref('03091756055'), 'https://wa.me/923091756055');
  assert.equal(
    getWhatsAppHref('0309-1756055', 'Hello'),
    'https://wa.me/923091756055?text=Hello'
  );
});

test('markCustomerAsPaid transfers pending into paid and zeros pending', () => {
  const sample: CustomerRecord = {
    uid: 'u1',
    connectionId: '1-ab',
    name: 'Usman',
    packageName: 'Super-20',
    paid: 500,
    pending: 1500,
    method: 'Cash',
    collectedBy: 'Kashif',
    type: 'Regular',
    dateTime: '1/10.9am',
    phone: '03001234567',
    note: '',
    topUp: 0,
    createdAt: 1,
  };
  const updated = markCustomerAsPaid(sample, 'Raast', '18/12.11am');
  assert.equal(updated.paid, 2000);
  assert.equal(updated.pending, 0);
  assert.equal(updated.method, 'Raast');
  assert.equal(updated.dateTime, '18/12.11am');
});

test('parseCsvOrTsv imports Google Sheets TSV and preserves leading zero phone numbers', () => {
  const tsv = [
    'ID\tNames\tPackage\tPaid\tPending\tMethod\tCollected By\tType\tDate & Time\tNumbers\tBuy Cost\tNote\tTop-Up',
    '10-hz\tHamza Khan\tSuper-30\t2500\t500\tEasypaisa\tKashif\tNew\t12/10.5pm E\t03091756055\t1974\tMain gate\t0',
  ].join('\n');

  const res = parseCsvOrTsv(tsv, 'Kashif');
  assert.equal(res.detectedDelimiter, 'tab');
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].connectionId, '10-hz');
  assert.equal(res.records[0].name, 'Hamza Khan');
  assert.equal(res.records[0].phone, '03091756055');
  assert.equal(res.records[0].paid, 2500);
  assert.equal(res.records[0].pending, 500);
  assert.equal(res.records[0].type, 'New');
  assert.equal(res.records[0].method, 'Easypaisa');
});

test('generateCsv hides Collected By in solo mode and keeps leading zeros', () => {
  const settings = createDefaultSettings();
  settings.mode = 'solo';
  const rows: CustomerRecord[] = [
    {
      uid: 'u1',
      connectionId: 'kashif-home',
      name: 'Kashif',
      packageName: 'Super-25',
      paid: 2200,
      pending: 0,
      method: 'Raast',
      collectedBy: 'Kashif',
      type: 'Regular',
      dateTime: '8/10.9am J',
      phone: '03091756055',
      note: 'Test, note',
      topUp: 0,
      createdAt: 1,
    },
  ];
  const csv = generateCsv(rows, settings, true);
  assert.equal(csv.includes('Collected By'), false);
  assert.equal(csv.includes('03091756055'), true);
  assert.equal(csv.includes('"Test, note"'), true);
});

test('filterCustomers respects search, status, method, and partner filters', () => {
  const rows: CustomerRecord[] = [
    {
      uid: '1',
      connectionId: '1-bl',
      name: 'Bilal',
      packageName: 'Super-20',
      paid: 2000,
      pending: 0,
      method: 'Easypaisa',
      collectedBy: 'Kashif',
      type: 'Regular',
      dateTime: '',
      phone: '03001234567',
      note: '',
      topUp: 0,
      createdAt: 1,
    },
    {
      uid: '2',
      connectionId: '2-im',
      name: 'Imran',
      packageName: 'Eco-10',
      paid: 0,
      pending: 1500,
      method: 'Cash',
      collectedBy: 'Mazhar',
      type: 'New',
      dateTime: '',
      phone: '03129876543',
      note: '',
      topUp: 0,
      createdAt: 2,
    },
  ];

  assert.equal(
    filterCustomers(
      rows,
      { search: '0312', status: 'all', method: 'all', partner: 'all', sortBy: 'default' },
      'partnership'
    ).length,
    1
  );
  assert.equal(
    filterCustomers(
      rows,
      { search: '', status: 'Pending', method: 'all', partner: 'Mazhar', sortBy: 'default' },
      'partnership'
    ).length,
    1
  );
  // In solo mode, partner filter is ignored
  assert.equal(
    filterCustomers(
      rows,
      { search: '', status: 'all', method: 'all', partner: 'Mazhar', sortBy: 'default' },
      'solo'
    ).length,
    2
  );
  // Legacy unpaid Cash shows as no method ('none') and is excluded from Cash filter
  assert.equal(getDisplayPaymentMethod(rows[1]), '');
  assert.equal(
    filterCustomers(
      rows,
      { search: '', status: 'all', method: 'none', partner: 'all', sortBy: 'default' },
      'solo'
    ).length,
    1
  );
  assert.equal(
    filterCustomers(
      rows,
      { search: '', status: 'all', method: 'Cash', partner: 'all', sortBy: 'default' },
      'solo'
    ).length,
    0
  );
});

test('parseCsvOrTsv leaves payment method empty when paid is 0 and method cell is blank', () => {
  const tsv = [
    'ID\tNames\tPackage\tPaid\tPending\tMethod\tCollected By\tType\tDate & Time\tNumbers\tBuy Cost\tNote\tTop-Up',
    '11-un\tTariq\tEco-10\t0\t1500\t\tKashif\tRegular\t\t03001119988\t798\t\t0',
  ].join('\n');
  const res = parseCsvOrTsv(tsv, 'Kashif');
  assert.equal(res.records[0].method, '');
});


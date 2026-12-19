import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMonthlyArchive,
  getBillingCycleWindow,
  getCalendarYearGrid,
  normalizeExpiryDay,
  prepareNextMonthCustomers,
} from './months.ts';
import { createDefaultSettings, createSeedCustomers } from './defaults.ts';

test('normalizeExpiryDay defaults to 9 and clamps to 1..28', () => {
  assert.equal(normalizeExpiryDay(undefined), 9);
  assert.equal(normalizeExpiryDay(0), 9);
  assert.equal(normalizeExpiryDay(9), 9);
  assert.equal(normalizeExpiryDay(31), 28);
});

test('getBillingCycleWindow handles before, on, and after the 9th expiry date', () => {
  const before = getBillingCycleWindow(new Date(2026, 11, 5), 9);
  assert.equal(before.startDate, '2026-11-10');
  assert.equal(before.expiryDate, '2026-12-09');
  assert.equal(before.label, 'Dec 2026');
  assert.equal(before.daysLeft, 4);
  assert.equal(before.isDueSoon, false);
  assert.equal(before.isDueToday, false);

  const soon = getBillingCycleWindow(new Date(2026, 11, 7), 9);
  assert.equal(soon.daysLeft, 2);
  assert.equal(soon.isDueSoon, true);

  const onExpiry = getBillingCycleWindow(new Date(2026, 11, 9), 9);
  assert.equal(onExpiry.startDate, '2026-11-10');
  assert.equal(onExpiry.expiryDate, '2026-12-09');
  assert.equal(onExpiry.daysLeft, 0);
  assert.equal(onExpiry.isDueToday, true);

  const afterRollover = getBillingCycleWindow(new Date(2026, 11, 10), 9);
  assert.equal(afterRollover.startDate, '2026-12-10');
  assert.equal(afterRollover.expiryDate, '2027-01-09');
  assert.equal(afterRollover.label, 'Jan 2027');
  assert.equal(afterRollover.daysLeft, 30);
  assert.equal(afterRollover.isDueSoon, false);
});

test('createMonthlyArchive stores immutable snapshot of summary and customers', () => {
  const settings = createDefaultSettings();
  const customers = createSeedCustomers(['Kashif', 'Mazhar']);
  const cycle = getBillingCycleWindow(new Date(2026, 11, 9), 9);

  const archive = createMonthlyArchive({
    cycle,
    settings,
    customers,
    closedBy: 'Kashif',
    closedAt: '2026-12-09T12:00:00.000Z',
  });

  // Mutate original list after archiving to confirm archive snapshot stays untouched
  customers[0].name = 'MUTATED';
  assert.notEqual(archive.customers[0].name, 'MUTATED');
  assert.equal(archive.expiryDate, '2026-12-09');
  assert.equal(archive.closingBalance, archive.summary.panel.currentBalance);
  assert.equal(archive.closedBy, 'Kashif');
});

test('prepareNextMonthCustomers resets paid/top-up, drops top-up-only rows, and preserves pending when enabled', () => {
  const base = createSeedCustomers(['Kashif', 'Mazhar']);
  const withTopUpOnly = [
    ...base,
    {
      uid: 'topup-only-1',
      connectionId: 'top-up',
      name: 'Panel Top-Up',
      packageName: '',
      paid: 0,
      pending: 0,
      method: 'Cash' as const,
      collectedBy: 'Kashif',
      type: 'Regular' as const,
      dateTime: '5/12',
      phone: '',
      note: 'Recharge',
      topUp: 25000,
      createdAt: 1,
    },
  ];

  const carried = prepareNextMonthCustomers(
    withTopUpOnly,
    { carryForwardCustomers: true, carryForwardPending: true },
    'Kashif',
    '2026-12-10T00:00:00.000Z'
  );
  assert.equal(carried.length, base.length);
  assert.ok(carried.every((c) => c.paid === 0 && c.topUp === 0));
  const pendingRow = carried.find((c) => c.connectionId === '3-mn');
  assert.equal(pendingRow?.pending, 1800);
  const freeRow = carried.find((c) => c.connectionId === 'kashif-home');
  assert.equal(freeRow?.type, 'Free');

  const clearedPending = prepareNextMonthCustomers(
    withTopUpOnly,
    { carryForwardCustomers: true, carryForwardPending: false },
    'Kashif'
  );
  assert.ok(clearedPending.every((c) => c.pending === 0));

  const freshEmpty = prepareNextMonthCustomers(
    withTopUpOnly,
    { carryForwardCustomers: false, carryForwardPending: false },
    'Kashif'
  );
  assert.equal(freshEmpty.length, 0);
});

test('getCalendarYearGrid marks closed and current months accurately', () => {
  const settings = createDefaultSettings();
  const customers = createSeedCustomers(['Kashif', 'Mazhar']);
  const decCycle = getBillingCycleWindow(new Date(2026, 11, 9), 9);
  const decArchive = createMonthlyArchive({
    cycle: decCycle,
    settings,
    customers,
    closedBy: 'Kashif',
    closedAt: '2026-12-09T10:00:00.000Z',
  });

  const janCycle = getBillingCycleWindow(new Date(2026, 11, 15), 9);
  const grid2026 = getCalendarYearGrid([decArchive], 2026, janCycle);
  assert.equal(grid2026.length, 12);
  assert.equal(grid2026[11].status, 'closed');
  assert.equal(grid2026[11].primaryArchive?.id, decArchive.id);
  assert.equal(grid2026[0].status, 'empty');

  const grid2027 = getCalendarYearGrid([decArchive], 2027, janCycle);
  assert.equal(grid2027[0].status, 'current');
});

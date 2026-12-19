import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendActivityLog,
  createActivityEntry,
  describeCustomerDiff,
  extractDriveFileId,
  isValidEmail,
} from './activity';
import type { CustomerRecord } from '../types/billing';

test('createActivityEntry and appendActivityLog record actor and keep newest first', () => {
  const entry1 = createActivityEntry(
    { name: 'Kashif', email: 'kashif@gmail.com', role: 'owner' },
    'add_customer',
    'Usman Tariq (9-ut)',
    'Added Super-30',
    '2026-12-18T10:00:00.000Z'
  );
  const entry2 = createActivityEntry(
    { name: 'Mazhar', email: 'mazhar@gmail.com', role: 'partner' },
    'mark_paid',
    'Usman Tariq (9-ut)',
    'Pending Rs 2,500 → Paid Rs 2,500',
    '2026-12-18T11:00:00.000Z'
  );

  const list = appendActivityLog([entry1], entry2);
  assert.equal(list.length, 2);
  assert.equal(list[0].actorName, 'Mazhar');
  assert.equal(list[0].actorRole, 'partner');
  assert.equal(list[1].actorName, 'Kashif');
});

test('describeCustomerDiff lists only changed fields clearly', () => {
  const before: CustomerRecord = {
    uid: '1',
    connectionId: '1-bl',
    name: 'Bilal',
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
  const diff = describeCustomerDiff(before, {
    ...before,
    paid: 2000,
    pending: 0,
    method: 'Raast',
  });
  assert.equal(diff.includes('Paid: Rs 500 → Rs 2,000'), true);
  assert.equal(diff.includes('Pending: Rs 1,500 → Rs 0'), true);
  assert.equal(diff.includes('Method: Cash → Raast'), true);
  assert.equal(diff.includes('Package:'), false);
});

test('extractDriveFileId handles raw IDs and full Google Drive URLs', () => {
  assert.equal(extractDriveFileId('1AbCdEfGhIjKlMnOpQrStUvWx'), '1AbCdEfGhIjKlMnOpQrStUvWx');
  assert.equal(
    extractDriveFileId('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view?usp=sharing'),
    '1AbCdEfGhIjKlMnOpQrStUvWx'
  );
  assert.equal(
    extractDriveFileId('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWx'),
    '1AbCdEfGhIjKlMnOpQrStUvWx'
  );
  assert.equal(extractDriveFileId('bad'), '');
});

test('isValidEmail validates Google emails accurately', () => {
  assert.equal(isValidEmail('mazhar@gmail.com'), true);
  assert.equal(isValidEmail('invalid-email'), false);
  assert.equal(isValidEmail('03091756055'), false);
});

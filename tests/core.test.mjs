import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as redisCache from '../redis-cache.mjs';
import * as r2Storage from '../r2-storage.mjs';
import {
  computeLendingSummary,
  computePendingCommission,
  computePropertyDealCommission,
  evaluateSafeExpression,
} from '../src/services/workspaceExtrasStore.ts';
import { isRecurringTransaction } from '../src/services/propertyOptionsStore.ts';
import { SAMPLE_BROADCAST_CSV, parseBroadcastCsv } from '../src/utils/broadcastCsv.ts';

test('redis-cache in-memory fallback supports get, set, del, and rate limits', async () => {
  await redisCache.cacheSet('unit:key', { ok: 42 }, 30);
  const val = await redisCache.cacheGet('unit:key');
  assert.deepEqual(val, { ok: 42 });

  await redisCache.cacheDel('unit:key');
  assert.equal(await redisCache.cacheGet('unit:key'), null);

  const b = `unit-rl-${Date.now()}`;
  const r1 = await redisCache.checkRateLimit(b, 2, 60);
  const r2 = await redisCache.checkRateLimit(b, 2, 60);
  const r3 = await redisCache.checkRateLimit(b, 2, 60);
  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.equal(r3.remaining, 0);
});

test('r2-storage sanitizes object keys and validates upload MIME & size', () => {
  const safe = r2Storage.sanitizeObjectKeySegment('../../etc/passwd');
  assert.equal(safe.includes('..'), false);
  assert.equal(safe.includes('/'), false);

  const key = r2Storage.buildPropertyObjectKey({
    propertyId: 'Prop Alpha #1',
    role: 'cover',
    contentType: 'image/webp',
  });
  assert.match(key, /^properties\/prop-alpha-1\/cover-\d+-[a-f0-9]+\.webp$/);

  assert.equal(
    r2Storage.validateUploadRequest({ contentType: 'image/webp', sizeBytes: 500_000 }).ok,
    true
  );
  assert.equal(
    r2Storage.validateUploadRequest({ contentType: 'application/x-msdownload', sizeBytes: 100 }).ok,
    false
  );
  assert.equal(
    r2Storage.validateUploadRequest({ contentType: 'image/jpeg', sizeBytes: 25 * 1024 * 1024 }).ok,
    false
  );

  // PDF brochure & floor plan support
  const brochureKey = r2Storage.buildPropertyObjectKey({
    propertyId: 'Prop Beta',
    role: 'brochure',
    contentType: 'application/pdf',
  });
  assert.match(brochureKey, /^properties\/prop-beta\/brochure-\d+-[a-f0-9]+\.pdf$/);

  const floorplanKey = r2Storage.buildPropertyObjectKey({
    propertyId: 'Prop Beta',
    role: 'floorplan',
    contentType: 'application/pdf',
  });
  assert.match(floorplanKey, /^properties\/prop-beta\/floorplan-\d+-[a-f0-9]+\.pdf$/);

  assert.equal(
    r2Storage.validateUploadRequest({ contentType: 'application/pdf', sizeBytes: 1_500_000 }).ok,
    true
  );
  assert.equal(
    r2Storage.validateUploadRequest({ contentType: 'text/html', sizeBytes: 100 }).ok,
    false
  );
});

test('evaluateSafeExpression computes safe math and blocks code injection', () => {
  assert.equal(evaluateSafeExpression('2+3*4'), 14);
  assert.equal(evaluateSafeExpression('(2+3)*4'), 20);
  assert.equal(evaluateSafeExpression('100*2%'), 2);
  assert.equal(evaluateSafeExpression('1500×6500'), 9750000);
  assert.equal(evaluateSafeExpression('-5+12'), 7);
  assert.equal(evaluateSafeExpression('10/0'), null);
  assert.equal(evaluateSafeExpression('alert(1)'), null);
});

test('isRecurringTransaction matches rental types accurately', () => {
  assert.equal(isRecurringTransaction('Lease'), true);
  assert.equal(isRecurringTransaction('Commercial Rent'), true);
  assert.equal(isRecurringTransaction('PG / Co-Living'), true);
  assert.equal(isRecurringTransaction('Sale'), false);
  assert.equal(isRecurringTransaction('Joint Venture'), false);
});

test('parseBroadcastCsv handles headers, BOM, quoted commas, reversed columns, dedupe, and invalid rows', () => {
  const sample = parseBroadcastCsv(SAMPLE_BROADCAST_CSV);
  assert.equal(sample.recipients.length, 3);
  assert.equal(sample.hasHeader, true);
  assert.equal(sample.duplicates, 0);
  assert.equal(sample.skippedInvalid, 0);

  const complex = parseBroadcastCsv(
    '\uFEFFFull Name,WhatsApp Number\r\n' +
      '"Patel, Rajesh",+91 98250 31450\r\n' +
      '"Shah, ""Priya""",9825031450\r\n' +
      'Invalid Row,12345\r\n' +
      'Amit Joshi,98790 44556\r\n'
  );
  assert.equal(complex.hasHeader, true);
  assert.equal(complex.totalRows, 4);
  assert.equal(complex.duplicates, 1);
  assert.equal(complex.skippedInvalid, 1);
  assert.equal(complex.recipients.length, 2);
  assert.deepEqual(complex.recipients[0], {
    name: 'Patel, Rajesh',
    phone: '+91 98250 31450',
  });
  assert.deepEqual(complex.recipients[1], {
    name: 'Amit Joshi',
    phone: '+91 98790 44556',
  });

  const reversed = parseBroadcastCsv('phone,name\n9898012345,Kunal Mehta\n');
  assert.equal(reversed.recipients.length, 1);
  assert.deepEqual(reversed.recipients[0], {
    name: 'Kunal Mehta',
    phone: '+91 98980 12345',
  });

  const headerlessSingle = parseBroadcastCsv('9825031450\n+91 98790 44556\n');
  assert.equal(headerlessSingle.hasHeader, false);
  assert.equal(headerlessSingle.detectedColumns, 'phone only');
  assert.equal(headerlessSingle.recipients.length, 2);
  assert.equal(headerlessSingle.recipients[0].name, '+91 98250 31450');
});

test('computePropertyDealCommission calculates percent, fixed, and own-property deals', () => {
  assert.equal(
    computePropertyDealCommission({
      dealBasis: 'commission',
      dealValue: 10_000_000,
      commissionType: 'percent',
      commissionRate: 2,
    }),
    200_000
  );
  assert.equal(
    computePropertyDealCommission({
      dealBasis: 'commission',
      dealValue: 5_000_000,
      commissionType: 'fixed',
      commissionRate: 75_000,
    }),
    75_000
  );
  assert.equal(
    computePropertyDealCommission({
      dealBasis: 'own_property',
      dealValue: 10_000_000,
      commissionType: 'percent',
      commissionRate: 2,
    }),
    0
  );
  assert.equal(
    computePropertyDealCommission({
      dealBasis: 'commission',
      dealValue: 0,
      commissionType: 'percent',
      commissionRate: 2,
    }),
    0
  );
});

test('computeLendingSummary computes balances, interest, overdue, and property return states', () => {
  const taken = computeLendingSummary(
    {
      id: 'l1',
      kind: 'money_taken',
      partyName: 'Ramesh Shah',
      principalAmount: 500_000,
      interestType: 'none',
      startDate: '2026-12-01',
      dueDate: '2027-01-15',
      paymentMode: 'Bank',
      status: 'active',
      repayments: [
        { id: 'r1', amount: 150_000, date: '2026-12-15', paymentMode: 'UPI' },
      ],
      createdAt: '2026-12-01T00:00:00Z',
    },
    '2026-12-29'
  );
  assert.equal(taken.totalDue, 500_000);
  assert.equal(taken.totalSettled, 150_000);
  assert.equal(taken.remaining, 350_000);
  assert.equal(taken.derivedStatus, 'partial');

  const outtakeFlat = computeLendingSummary(
    {
      id: 'l2',
      kind: 'money_outtake',
      partyName: 'Vikram Patel',
      principalAmount: 100_000,
      interestType: 'flat',
      interestRatePercent: 10,
      startDate: '2026-10-01',
      dueDate: '2026-11-01',
      paymentMode: 'Bank',
      status: 'active',
      repayments: [],
      createdAt: '2026-10-01T00:00:00Z',
    },
    '2026-12-29'
  );
  assert.equal(outtakeFlat.interestAmount, 10_000);
  assert.equal(outtakeFlat.totalDue, 110_000);
  assert.equal(outtakeFlat.derivedStatus, 'overdue');

  const outtakeAnnual = computeLendingSummary(
    {
      id: 'l3',
      kind: 'money_outtake',
      partyName: 'Priya Mehta',
      principalAmount: 365_000,
      interestType: 'annual',
      interestRatePercent: 10,
      startDate: '2026-01-01',
      dueDate: '2026-04-11', // 100 days
      paymentMode: 'Bank',
      status: 'active',
      repayments: [{ id: 'r2', amount: 375_000, date: '2026-04-10', paymentMode: 'Bank' }],
      createdAt: '2026-01-01T00:00:00Z',
    },
    '2026-12-29'
  );
  assert.equal(outtakeAnnual.interestAmount, 10_000);
  assert.equal(outtakeAnnual.totalDue, 375_000);
  assert.equal(outtakeAnnual.remaining, 0);
  assert.equal(outtakeAnnual.derivedStatus, 'settled');

  const propReturned = computeLendingSummary(
    {
      id: 'l4',
      kind: 'property_lend',
      partyName: 'Tenant Co',
      principalAmount: 100_000,
      interestType: 'none',
      startDate: '2026-01-01',
      dueDate: '2026-06-01',
      paymentMode: 'Bank',
      status: 'returned',
      repayments: [],
      createdAt: '2026-01-01T00:00:00Z',
    },
    '2026-12-29'
  );
  assert.equal(propReturned.remaining, 0);
  assert.equal(propReturned.derivedStatus, 'returned');
});

test('PWA manifest download name is strictly Protex', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.name, 'Protex');
  assert.equal(manifest.short_name, 'Protex');
});

test('property_lend separates rent from security deposit and tracks pending commission & overpayment', () => {
  const propActive = computeLendingSummary(
    {
      id: 'p1',
      kind: 'property_lend',
      partyName: 'Alpha Office',
      principalAmount: 100_000,
      periodicAmount: 30_000,
      interestType: 'none',
      startDate: '2026-10-01',
      dueDate: '2027-09-30',
      paymentMode: 'Bank',
      status: 'active',
      repayments: [
        { id: 'rp1', kind: 'rent', amount: 30_000, date: '2026-11-01', paymentMode: 'UPI' },
        { id: 'rp2', kind: 'deposit_received', amount: 20_000, date: '2026-11-05', paymentMode: 'Bank' },
        { id: 'rp3', kind: 'deposit_refund', amount: 10_000, date: '2026-12-01', paymentMode: 'Bank' },
      ],
      createdAt: '2026-10-01T00:00:00Z',
    },
    '2026-12-29'
  );
  assert.equal(propActive.rentCollected, 30_000);
  assert.equal(propActive.depositReceived, 20_000);
  assert.equal(propActive.depositRefunded, 10_000);
  assert.equal(propActive.remaining, 110_000); // 100k + 20k - 10k (rent NEVER deducted from deposit!)

  const overpaid = computeLendingSummary(
    {
      id: 'ov1',
      kind: 'money_taken',
      partyName: 'Lender X',
      principalAmount: 100_000,
      interestType: 'none',
      startDate: '2026-12-01',
      paymentMode: 'Bank',
      status: 'active',
      repayments: [{ id: 'r1', kind: 'repayment', amount: 105_000, date: '2026-12-20', paymentMode: 'Bank' }],
      createdAt: '2026-12-01T00:00:00Z',
    },
    '2026-12-29'
  );
  assert.equal(overpaid.remaining, 0);
  assert.equal(overpaid.overpaidAmount, 5_000);
  assert.equal(overpaid.derivedStatus, 'settled');

  assert.equal(
    computePendingCommission({
      dealBasis: 'commission',
      direction: 'in',
      amount: 50_000,
      commissionAmount: 200_000,
      commissionStatus: 'partial',
    }),
    150_000
  );
  assert.equal(
    computePendingCommission({
      dealBasis: 'commission',
      direction: 'in',
      amount: 0,
      commissionAmount: 200_000,
      commissionStatus: 'pending',
    }),
    200_000
  );
  assert.equal(
    computePendingCommission({
      dealBasis: 'commission',
      direction: 'in',
      amount: 200_000,
      commissionAmount: 200_000,
      commissionStatus: 'received',
    }),
    0
  );

  const crmTypes = fs.readFileSync(new URL('../src/types/crm.ts', import.meta.url), 'utf8');
  assert.equal(crmTypes.includes('personal_finance'), false);
});

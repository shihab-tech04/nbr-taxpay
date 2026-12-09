import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterOwnedLocalCorrections,
  resolveCorrectionSourceAttribution,
} from '../src/utils/correctionAttribution';
import type { ChallanReceipt, CorrectionRequest } from '../src/types/tax';

const baseReceipt = (overrides: Partial<ChallanReceipt> = {}): ChallanReceipt => ({
  id: 'rcpt-1',
  paymentTransactionId: '00000000-0000-4000-8000-000000000001',
  challanNo: 'AC-2026-09-0001',
  tokenNumber: 'TOK-0001',
  paymentCategory: 'OTHER_TAX_PAYMENT',
  assessmentYear: '2025-2026',
  payerName: 'Payer One',
  payerTin: '999999999999',
  taxpayerName: 'Parent Entity',
  taxpayerTin: '999999999999',
  taxZone: 'Zone 1',
  taxCircle: 'Circle 01',
  items: [
    {
      headId: 1,
      economicCode: '1-1141-0010-0101',
      headNameEn: 'Head Alpha',
      taxAmount: 2000,
      penaltyAmount: 0,
      surchargeAmount: 0,
      interestAmount: 0,
      totalAmount: 2000,
    },
  ],
  totalAmount: 2000,
  paymentMethod: 'BKASH',
  gatewayTransactionId: 'gw-1',
  treasuryStatus: 'GATEWAY_SUCCESS',
  taxCreditStatus: 'PENDING_RECONCILIATION',
  createdAt: '2026-12-01T10:00:00Z',
  isSimulatedDemo: true,
  ...overrides,
});

test('single allocation with empty source TIN never falls back to parent TIN (display == submit parity)', () => {
  const receipt = baseReceipt({
    taxpayerTin: '999999999999',
    allocationItems: [
      {
        allocationId: 'alloc-empty-tin',
        taxpayerName: 'Beneficiary Without Tin',
        taxpayerTin: '',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '2025-2026',
        amountMinor: 200000,
        economicCode: '1-1141-0010-0101',
      },
    ],
  });

  const resolved = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: '',
    allocationIndexInput: '',
  });

  assert.equal(resolved.selectedIndex, 0);
  assert.equal(resolved.sourceTin, '');
  assert.equal(resolved.sourceTaxpayerName, 'Beneficiary Without Tin');
});

test('invalid contextual allocation ID never falls back implicitly to first allocation (single or multi)', () => {
  const singleReceipt = baseReceipt({
    allocationItems: [
      {
        allocationId: 'alloc-real-01',
        taxpayerName: 'Solo Beneficiary',
        taxpayerTin: '777666555444',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '2025-2026',
        amountMinor: 200000,
        economicCode: '1-1141-0010-0101',
      },
    ],
  });

  const resolved = resolveCorrectionSourceAttribution({
    selectedReceipt: singleReceipt,
    selectedHistorical: undefined,
    contextualAllocationId: 'alloc-DOES-NOT-EXIST',
    allocationIndexInput: '0',
  });

  assert.equal(resolved.invalidContextualAllocation, true);
  assert.equal(resolved.selectedIndex, -1);
  assert.equal(resolved.selectedAllocation, undefined);
  assert.equal(resolved.sourceTin, '');
  assert.equal(resolved.currentAY, '');
  assert.equal(resolved.currentCircle, '');
  assert.equal(resolved.currentHeadCode, '');
});

test('reordered accounting lines with equal length are bound by amount+head proof, not array index', () => {
  const receipt = baseReceipt({
    totalAmount: 5000,
    items: [
      {
        headId: 2,
        economicCode: '1-1141-0010-0102',
        headNameEn: 'Head Beta',
        taxAmount: 3000,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 3000,
      },
      {
        headId: 1,
        economicCode: '1-1141-0010-0101',
        headNameEn: 'Head Alpha',
        taxAmount: 2000,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 2000,
      },
    ],
    allocationItems: [
      {
        allocationId: 'alloc-01',
        taxpayerName: 'Recipient Alpha',
        taxpayerTin: '555111222333',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '2025-2026',
        amountMinor: 200000,
      },
      {
        allocationId: 'alloc-02',
        taxpayerName: 'Recipient Beta',
        taxpayerTin: '888444555666',
        paymentServiceEn: 'Head Beta',
        paymentServiceBn: 'খাত বিটা',
        assessmentYear: '2024-2025',
        amountMinor: 300000,
      },
    ],
  });

  const alloc0 = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: '',
    allocationIndexInput: '0',
  });
  const alloc1 = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: '',
    allocationIndexInput: '1',
  });

  // Bound by headNameEn + amountMinor correspondence, NOT swapped index!
  assert.equal(alloc0.currentHeadCode, '1-1141-0010-0101');
  assert.equal(alloc1.currentHeadCode, '1-1141-0010-0102');
});

test('mismatched accounting lines with equal array length return Not recorded (empty string)', () => {
  const receipt = baseReceipt({
    totalAmount: 5000,
    reusableAccountingLines: [
      {
        headId: 99,
        economicCode: '1-9999-0000-9999',
        headNameEn: 'Completely Different Head',
        taxAmount: 2500,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 2500,
      },
      {
        headId: 98,
        economicCode: '1-8888-0000-8888',
        headNameEn: 'Another Different Head',
        taxAmount: 2500,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 2500,
      },
    ],
    items: [
      {
        headId: 99,
        economicCode: '1-9999-0000-9999',
        headNameEn: 'Completely Different Head',
        taxAmount: 2500,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 2500,
      },
      {
        headId: 98,
        economicCode: '1-8888-0000-8888',
        headNameEn: 'Another Different Head',
        taxAmount: 2500,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 2500,
      },
    ],
    allocationItems: [
      {
        allocationId: 'alloc-01',
        taxpayerName: 'Recipient Alpha',
        taxpayerTin: '555111222333',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '2025-2026',
        amountMinor: 200000,
      },
      {
        allocationId: 'alloc-02',
        taxpayerName: 'Recipient Beta',
        taxpayerTin: '888444555666',
        paymentServiceEn: 'Head Beta',
        paymentServiceBn: 'খাত বিটা',
        assessmentYear: '2024-2025',
        amountMinor: 300000,
      },
    ],
  });

  const alloc0 = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: '',
    allocationIndexInput: '0',
  });
  assert.equal(alloc0.currentHeadCode, '');
});

test('per-allocation circle provenance suppresses parent circle fallback when sibling allocation omits circle', () => {
  const receipt = baseReceipt({
    taxCircle: 'Circle 01',
    allocationItems: [
      {
        allocationId: 'alloc-01',
        taxpayerName: 'Recipient Alpha',
        taxpayerTin: '555111222333',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '2025-2026',
        amountMinor: 200000,
        taxCircle: 'Circle 14',
      },
      {
        allocationId: 'alloc-02',
        taxpayerName: 'Recipient Beta',
        taxpayerTin: '888444555666',
        paymentServiceEn: 'Head Beta',
        paymentServiceBn: 'খাত বিটা',
        assessmentYear: '2024-2025',
        amountMinor: 300000,
        // No taxCircle on allocation 2
      },
    ],
  });

  const alloc0 = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: '',
    allocationIndexInput: '0',
  });
  const alloc1 = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: '',
    allocationIndexInput: '1',
  });

  assert.equal(alloc0.currentCircle, 'Circle 14');
  assert.equal(alloc1.currentCircle, '');
});

test('parent-only payment (0 allocations) exposes parent TIN, circle, AY, and single-item head code', () => {
  const receipt = baseReceipt({
    taxpayerTin: '333222111000',
    taxpayerName: 'Historical Entity',
    taxCircle: 'Circle 12',
    assessmentYear: '2023-2024',
    allocationItems: undefined,
  });

  const resolved = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: '',
    allocationIndexInput: '',
  });

  assert.equal(resolved.sourceTin, '333222111000');
  assert.equal(resolved.currentCircle, 'Circle 12');
  assert.equal(resolved.currentAY, '2023-2024');
  assert.equal(resolved.currentHeadCode, '1-1141-0010-0101');
});

test('historical reference retains restricted parent-only review (no invented TIN, circle, or head)', () => {
  const resolved = resolveCorrectionSourceAttribution({
    selectedReceipt: undefined,
    selectedHistorical: {
      reference: 'HIST-2024-01',
      year: '2023-2024',
      amount: 12000,
      title: 'Advance Tax',
    },
    contextualAllocationId: '',
    allocationIndexInput: '',
  });

  assert.equal(resolved.currentAY, '2023-2024');
  assert.equal(resolved.sourceTin, '');
  assert.equal(resolved.currentCircle, '');
  assert.equal(resolved.currentHeadCode, '');
});

test('filterOwnedLocalCorrections rejects blank TINs, cross-owner cases, and wrong allocation IDs', () => {
  const multiReceipt = baseReceipt({
    challanNo: 'AC-MULTI-1',
    payerTin: '999999999999',
    taxpayerTin: '',
    allocationItems: [
      {
        allocationId: 'alloc-A',
        taxpayerName: 'Alpha',
        taxpayerTin: '555111222333',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '2025-2026',
        amountMinor: 200000,
      },
      {
        allocationId: 'alloc-B',
        taxpayerName: 'Beta',
        taxpayerTin: '888444555666',
        paymentServiceEn: 'Head Beta',
        paymentServiceBn: 'খাত বিটা',
        assessmentYear: '2024-2025',
        amountMinor: 300000,
      },
    ],
  });

  const mkCase = (id: string, overrides: Partial<CorrectionRequest>): CorrectionRequest => ({
    id,
    ticketNo: `T-${id}`,
    challanNo: 'AC-MULTI-1',
    taxpayerTin: '555111222333',
    taxpayerName: 'Alpha',
    requestedBy: 'Payer One',
    requestDate: '2026-12-09',
    lastUpdated: '2026-12-09',
    currentAssessmentYear: '2025-2026',
    proposedAssessmentYear: '2024-2025',
    currentCircle: 'Circle 01',
    proposedCircle: 'Circle 01',
    currentHeadCode: '1-1141-0010-0101',
    proposedHeadCode: '1-1141-0010-0101',
    reason: 'Valid reason with more than ten characters.',
    workflowStage: 'MAKER_SUBMITTED',
    ...overrides,
  });

  const allCases = [
    mkCase('valid-A', { targetAllocationId: 'alloc-A', taxpayerTin: '555111222333' }),
    mkCase('valid-B', { targetAllocationId: 'alloc-B', taxpayerTin: '888444555666' }),
    mkCase('blank-tin', { targetAllocationId: undefined, taxpayerTin: '' }),
    mkCase('spoofed-tin-on-A', { targetAllocationId: 'alloc-A', taxpayerTin: '888444555666' }),
    mkCase('untargeted-multi', { targetAllocationId: undefined, taxpayerTin: '555111222333' }),
    mkCase('other-challan', { challanNo: 'AC-OTHER-OWNER', targetAllocationId: 'alloc-A', taxpayerTin: '555111222333' }),
  ];

  // Unscoped payer view: only valid targeted allocations match their own TIN
  const payerVisible = filterOwnedLocalCorrections({
    corrections: allCases,
    visibleReceipts: [multiReceipt],
    ownerTin: '999999999999',
  });
  assert.deepEqual(
    payerVisible.map((c) => c.id),
    ['valid-A', 'valid-B'],
  );

  // Scoped recipient view (alloc-B only): cannot see alloc-A!
  const scopedRecipientVisible = filterOwnedLocalCorrections({
    corrections: allCases,
    visibleReceipts: [multiReceipt],
    ownerTin: '888444555666',
    scopedAllocationId: 'alloc-B',
  });
  assert.deepEqual(
    scopedRecipientVisible.map((c) => c.id),
    ['valid-B'],
  );
});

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
    payerTin: '333222111000',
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

test('A1 reproduction: duplicate identical head/amount with reversed reusableAccountingLines returns empty (Not recorded), never positional CODE-B', () => {
  const receipt = baseReceipt({
    totalAmount: 200,
    items: [
      {
        headId: 101,
        economicCode: 'CODE-A',
        headNameEn: 'Same head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
      {
        headId: 102,
        economicCode: 'CODE-B',
        headNameEn: 'Same head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
    ],
    reusableAccountingLines: [
      {
        headId: 102,
        economicCode: 'CODE-B',
        headNameEn: 'Same head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
      {
        headId: 101,
        economicCode: 'CODE-A',
        headNameEn: 'Same head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
    ],
    allocationItems: [
      {
        allocationId: 'alloc-A',
        taxpayerName: 'Taxpayer A',
        taxpayerTin: '111222333444',
        paymentServiceEn: 'Same head',
        paymentServiceBn: 'একই খাত',
        assessmentYear: '2025-2026',
        amountMinor: 10000,
      },
      {
        allocationId: 'alloc-B',
        taxpayerName: 'Taxpayer B',
        taxpayerTin: '555666777888',
        paymentServiceEn: 'Same head',
        paymentServiceBn: 'একই খাত',
        assessmentYear: '2025-2026',
        amountMinor: 10000,
      },
    ],
  });

  const resolvedA = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: 'alloc-A',
    allocationIndexInput: '',
  });
  assert.equal(resolvedA.selectedIndex, 0);
  assert.equal(resolvedA.sourceTin, '111222333444');
  assert.equal(resolvedA.currentHeadCode, '');

  const resolvedB = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: 'alloc-B',
    allocationIndexInput: '',
  });
  assert.equal(resolvedB.selectedIndex, 1);
  assert.equal(resolvedB.sourceTin, '555666777888');
  assert.equal(resolvedB.currentHeadCode, '');
});

test('A1: conflicting items vs reusableAccountingLines fails closed; duplicate same consistent code succeeds; missing code on matching line fails closed; direct allocation.economicCode wins', () => {
  const conflictingReceipt = baseReceipt({
    totalAmount: 100,
    items: [
      {
        headId: 1,
        economicCode: 'CODE-ITEMS',
        headNameEn: 'Shared Head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
    ],
    reusableAccountingLines: [
      {
        headId: 1,
        economicCode: 'CODE-REUSABLE',
        headNameEn: 'Shared Head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
    ],
    allocationItems: [
      {
        allocationId: 'alloc-conflict',
        taxpayerName: 'Conflict User',
        taxpayerTin: '222333444555',
        paymentServiceEn: 'Shared Head',
        paymentServiceBn: 'শেয়ার্ড খাত',
        assessmentYear: '2025-2026',
        amountMinor: 10000,
      },
    ],
  });

  assert.equal(
    resolveCorrectionSourceAttribution({
      selectedReceipt: conflictingReceipt,
      selectedHistorical: undefined,
      contextualAllocationId: 'alloc-conflict',
      allocationIndexInput: '',
    }).currentHeadCode,
    '',
  );

  // Direct authoritative allocation.economicCode takes precedence even if arrays conflict
  const directCodeReceipt = baseReceipt({
    ...conflictingReceipt,
    allocationItems: [
      {
        ...conflictingReceipt.allocationItems![0],
        economicCode: '1-1141-0010-0101',
      },
    ],
  });
  assert.equal(
    resolveCorrectionSourceAttribution({
      selectedReceipt: directCodeReceipt,
      selectedHistorical: undefined,
      contextualAllocationId: 'alloc-conflict',
      allocationIndexInput: '',
    }).currentHeadCode,
    '1-1141-0010-0101',
  );

  // Duplicate identical head/amount with ONE consistent code across all matching lines
  const consistentDuplicateReceipt = baseReceipt({
    totalAmount: 200,
    items: [
      {
        headId: 1,
        economicCode: 'CODE-SAME',
        headNameEn: 'Same head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
      {
        headId: 1,
        economicCode: 'CODE-SAME',
        headNameEn: 'Same head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
    ],
    reusableAccountingLines: [
      {
        headId: 1,
        economicCode: 'CODE-SAME',
        headNameEn: 'Same head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
      {
        headId: 1,
        economicCode: 'CODE-SAME',
        headNameEn: 'Same head',
        taxAmount: 100,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 100,
      },
    ],
    allocationItems: [
      {
        allocationId: 'alloc-dup-1',
        taxpayerName: 'Taxpayer 1',
        taxpayerTin: '111000111000',
        paymentServiceEn: 'Same head',
        paymentServiceBn: 'একই খাত',
        assessmentYear: '2025-2026',
        amountMinor: 10000,
      },
      {
        allocationId: 'alloc-dup-2',
        taxpayerName: 'Taxpayer 2',
        taxpayerTin: '222000222000',
        paymentServiceEn: 'Same head',
        paymentServiceBn: 'একই খাত',
        assessmentYear: '2025-2026',
        amountMinor: 10000,
      },
    ],
  });
  assert.equal(
    resolveCorrectionSourceAttribution({
      selectedReceipt: consistentDuplicateReceipt,
      selectedHistorical: undefined,
      contextualAllocationId: 'alloc-dup-2',
      allocationIndexInput: '',
    }).currentHeadCode,
    'CODE-SAME',
  );

  // One matching line has unknown/empty code while another has a code -> fail closed
  const partialUnknownReceipt = baseReceipt({
    ...consistentDuplicateReceipt,
    items: [
      consistentDuplicateReceipt.items[0],
      { ...consistentDuplicateReceipt.items[1], economicCode: '' },
    ],
    reusableAccountingLines: undefined,
  });
  assert.equal(
    resolveCorrectionSourceAttribution({
      selectedReceipt: partialUnknownReceipt,
      selectedHistorical: undefined,
      contextualAllocationId: 'alloc-dup-1',
      allocationIndexInput: '',
    }).currentHeadCode,
    '',
  );
});

test('A2: multi-allocation receipt never guesses missing allocation AY or circle from parent receipt', () => {
  const receipt = baseReceipt({
    assessmentYear: '2025-2026',
    taxCircle: 'Circle 01 (First Allocation Only)',
    taxpayerTin: '555111222333',
    allocationItems: [
      {
        allocationId: 'alloc-1',
        taxpayerName: 'Alpha',
        taxpayerTin: '555111222333',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '2025-2026',
        amountMinor: 100000,
        // No per-allocation taxCircle
      },
      {
        allocationId: 'alloc-2',
        taxpayerName: 'Beta',
        taxpayerTin: '888444555666',
        paymentServiceEn: 'Head Beta',
        paymentServiceBn: 'খাত বিটা',
        assessmentYear: '',
        amountMinor: 100000,
        // Neither taxCircle nor assessmentYear recorded
      },
    ],
  });

  const alloc0 = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: 'alloc-1',
    allocationIndexInput: '',
  });
  const alloc1 = resolveCorrectionSourceAttribution({
    selectedReceipt: receipt,
    selectedHistorical: undefined,
    contextualAllocationId: 'alloc-2',
    allocationIndexInput: '',
  });

  assert.equal(alloc0.currentAY, '2025-2026');
  assert.equal(alloc0.currentCircle, '');
  assert.equal(alloc1.currentAY, '');
  assert.equal(alloc1.currentCircle, '');
});

test('A2: single-allocation documented shared parent circle/AY applies only when parent identity matches allocation (no cross-taxpayer or blank-TIN leakage)', () => {
  // Matches disconnectedRecipientNotices / disconnectedDemoStory single-allocation contract:
  // receipt.taxpayerTin === allocation.taxpayerTin and parent holds the single allocation's circle
  const matchingSingle = baseReceipt({
    taxpayerTin: '444555666777',
    payerTin: '444555666777',
    taxCircle: 'Circle 22',
    assessmentYear: '2025-2026',
    allocationItems: [
      {
        allocationId: 'alloc-single',
        taxpayerName: 'Single Recipient',
        taxpayerTin: '444555666777',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '',
        amountMinor: 200000,
      },
    ],
  });
  const resolvedMatching = resolveCorrectionSourceAttribution({
    selectedReceipt: matchingSingle,
    selectedHistorical: undefined,
    contextualAllocationId: 'alloc-single',
    allocationIndexInput: '',
  });
  assert.equal(resolvedMatching.currentCircle, 'Circle 22');
  assert.equal(resolvedMatching.currentAY, '2025-2026');

  // Mismatched parent TIN (e.g. payer TIN on parent vs different beneficiary TIN on allocation):
  // never attribute parent circle/AY to a different taxpayer's allocation
  const mismatchedSingle = baseReceipt({
    taxpayerTin: '999999999999',
    taxCircle: 'Payer Circle 01',
    assessmentYear: '2025-2026',
    allocationItems: [
      {
        allocationId: 'alloc-other',
        taxpayerName: 'Different Beneficiary',
        taxpayerTin: '444555666777',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '',
        amountMinor: 200000,
      },
    ],
  });
  const resolvedMismatch = resolveCorrectionSourceAttribution({
    selectedReceipt: mismatchedSingle,
    selectedHistorical: undefined,
    contextualAllocationId: 'alloc-other',
    allocationIndexInput: '',
  });
  assert.equal(resolvedMismatch.currentCircle, '');
  assert.equal(resolvedMismatch.currentAY, '');
});

test('A2: filterOwnedLocalCorrections enforces owner isolation for non-User1 accounts even if unrelated receipts are passed', () => {
  const otherOwnerReceipt = baseReceipt({
    challanNo: 'AC-USER2-ONLY',
    payerTin: '777777777777',
    taxpayerTin: '777777777777',
    allocationItems: [
      {
        allocationId: 'alloc-u2',
        taxpayerName: 'User 2',
        taxpayerTin: '777777777777',
        paymentServiceEn: 'Head Alpha',
        paymentServiceBn: 'খাত আলফা',
        assessmentYear: '2025-2026',
        amountMinor: 200000,
      },
    ],
  });

  const user2Case: CorrectionRequest = {
    id: 'case-u2',
    ticketNo: 'T-U2',
    challanNo: 'AC-USER2-ONLY',
    targetAllocationId: 'alloc-u2',
    taxpayerTin: '777777777777',
    taxpayerName: 'User 2',
    requestedBy: 'User 2',
    requestDate: '2026-12-09',
    lastUpdated: '2026-12-09',
    currentAssessmentYear: '2025-2026',
    proposedAssessmentYear: '2024-2025',
    currentCircle: 'Circle 01',
    proposedCircle: 'Circle 02',
    currentHeadCode: '1-1141-0010-0101',
    proposedHeadCode: '1-1141-0010-0101',
    reason: 'User 2 local correction test case.',
    workflowStage: 'MAKER_SUBMITTED',
  };

  // User 3 (TIN 333333333333) must NEVER see User 2's case
  const user3Visible = filterOwnedLocalCorrections({
    corrections: [user2Case],
    visibleReceipts: [otherOwnerReceipt],
    ownerTin: '333333333333',
  });
  assert.deepEqual(user3Visible, []);

  // User 2 (TIN 777777777777) sees own case
  const user2Visible = filterOwnedLocalCorrections({
    corrections: [user2Case],
    visibleReceipts: [otherOwnerReceipt],
    ownerTin: '777777777777',
  });
  assert.deepEqual(
    user2Visible.map((c) => c.id),
    ['case-u2'],
  );
});


test('jurisdiction provenance: unavailable, representative and mismatched-payer snapshots cannot inherit parent Circle', () => {
  const receipt=baseReceipt({
    taxpayerTin:'444555666777',payerTin:'444555666777',taxCircle:'Circle 22',
    allocationItems:[{allocationId:'x',taxpayerTin:'444555666777',taxpayerName:'Recipient',
      paymentServiceEn:'Head Alpha',paymentServiceBn:'Head Alpha',assessmentYear:'2025-2026',amountMinor:200000}],
  });
  const circle=(selectedReceipt:ChallanReceipt)=>resolveCorrectionSourceAttribution({
    selectedReceipt,selectedHistorical:undefined,contextualAllocationId:'x',allocationIndexInput:'',
  }).currentCircle;
  assert.equal(circle(receipt),'Circle 22');
  assert.equal(circle({...receipt,payerTin:'999999999999'}),'');
  assert.equal(circle({...receipt,isRepresentativePayment:true}),'');
  assert.equal(circle({...receipt,taxpayerTin:''}),'');
  assert.equal(circle({...receipt,allocationItems:[{...receipt.allocationItems![0],jurisdictionSource:'UNAVAILABLE'}]}),'');
  assert.equal(circle({...receipt,isRepresentativePayment:true,allocationItems:[{...receipt.allocationItems![0],taxCircle:'Circle 14'}]}),'Circle 14');
});

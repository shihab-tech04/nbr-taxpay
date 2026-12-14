import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChallanReceipt } from '../src/types/tax';
import { INITIAL_RECEIPTS } from '../src/data/mockData';
import { buildPaymentCertificateModel, canViewPaymentCertificate, formatCertificateLineReferences, groupCertificateLinesByTaxpayer } from '../src/services/paymentCertificateModel';

const parentId = '3f3a5de8-1f5b-45a4-8a76-87c53e72c001';
const baseReceipt: ChallanReceipt = {
  id: parentId,
  paymentTransactionId: parentId,
  challanNo: 'CH-2026-00051',
  tokenNumber: 'TOKEN-2026-51',
  paymentCategory: 'PENALTY',
  assessmentYear: '2026-27',
  payerName: 'Payer One',
  payerTin: '1111111111111',
  taxpayerName: 'Recipient One',
  taxpayerTin: '2222222222222',
  isRepresentativePayment: true,
  taxZone: 'Taxes Zone 1',
  taxCircle: 'Circle 1',
  isWithholding: false,
  items: [{
    headId: 120, economicCode: '1-1001-0000-1201', headNameEn: 'Penalty',
    taxAmount: 0, penaltyAmount: 50, surchargeAmount: 0, interestAmount: 0,
    totalAmount: 50,
  }],
  totalAmount: 50,
  paymentMethod: 'BKASH',
  gatewayTransactionId: parentId,
  treasuryStatus: 'GATEWAY_SUCCESS',
  taxCreditStatus: 'PENDING_RECONCILIATION',
  createdAt: '2026-11-12T04:30:00.000Z',
  completedAt: '2026-11-12T04:30:00.000Z',
  isSimulatedDemo: true,
};

test('individual certificate is distinct, parent-linked and retains payer, recipient, head, year and total', () => {
  const model = buildPaymentCertificateModel(baseReceipt);
  assert.ok(model);
  assert.equal(model.contractVersion, 1);
  assert.equal(model.paymentTransactionId, parentId);
  assert.equal(model.certificateReference, 'SK-PC-' + parentId);
  assert.equal(model.paymentReference, 'CH-2026-00051');
  assert.equal(model.payerName, 'Payer One');
  assert.equal(model.payerTin, '1111111111111');
  assert.equal(model.lines[0].recipientName, 'Recipient One');
  assert.equal(model.lines[0].recipientTin, '2222222222222');
  assert.equal(model.lines[0].descriptionEn, 'Penalty');
  assert.equal(model.lines[0].assessmentYear, '2026-27');
  assert.equal(model.lines[0].amountMinor, 5000);
  assert.equal(model.totalMinor, 5000);
  assert.equal('treasuryStatus' in model, false);
  assert.equal('taxCreditStatus' in model, false);
});

test('one combined certificate retains each reconciled beneficiary, head, year and amount', () => {
  const receipt: ChallanReceipt = {
    ...baseReceipt,
    paymentCategory: 'OTHER_TAX_PAYMENT',
    assessmentYear: '2025-26, 2026-27',
    items: [],
    totalAmount: 50,
    allocationItems: [
      { taxpayerName: 'Recipient One', taxpayerTin: '2222222222222', paymentServiceEn: 'Advance Tax', paymentServiceBn: 'অগ্রিম কর', assessmentYear: '2025-26', amountMinor: 1500, economicCode: '64' },
      { taxpayerName: 'Recipient Two', taxpayerTin: '3333333333333', paymentServiceEn: 'Demand Notice Tax', paymentServiceBn: 'দাবিনামার কর', assessmentYear: '2026-27', amountMinor: 3500, economicCode: '135' },
    ],
  };
  const model = buildPaymentCertificateModel(receipt);
  assert.ok(model);
  assert.equal(model.lines.length, 2);
  assert.deepEqual(model.lines.map(line => [
    line.recipientTin, line.descriptionEn, line.economicCode, line.assessmentYear, line.amountMinor,
  ]), [
    ['2222222222222', 'Advance Tax', '64', '2025-26', 1500],
    ['3333333333333', 'Demand Notice Tax', '135', '2026-27', 3500],
  ]);
  assert.deepEqual(model.assessmentYears, ['2025-26', '2026-27']);
  assert.equal(model.totalMinor, 5000);
});

test('combined certificate rejects mismatched original receipt head, amount and row count', () => {
  const lines = [
    { headId: 121, economicCode: '64', headNameEn: 'Advance Tax',
      taxAmount: 15, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 15 },
    { headId: 145, economicCode: '135', headNameEn: 'Demand Notice Tax',
      taxAmount: 35, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 35 },
  ];
  const allocations = [
    { taxpayerName: 'Recipient One', taxpayerTin: '2222222222222', paymentServiceEn: 'Advance Tax',
      paymentServiceBn: 'অগ্রিম কর', assessmentYear: '2025-26', amountMinor: 1500, economicCode: '64' },
    { taxpayerName: 'Recipient Two', taxpayerTin: '3333333333333', paymentServiceEn: 'Demand Notice Tax',
      paymentServiceBn: 'দাবিনামার কর', assessmentYear: '2026-27', amountMinor: 3500, economicCode: '135' },
  ];
  const saved: ChallanReceipt = { ...baseReceipt, paymentCategory: 'OTHER_TAX_PAYMENT',
    assessmentYear: '2025-26, 2026-27', items: lines, allocationItems: allocations, totalAmount: 50 };
  const original = JSON.stringify(saved);
  assert.equal(buildPaymentCertificateModel(saved)?.lines.length, 2);
  // Older recorded parents without receipt line rows can still use their saved allocations.
  assert.equal(buildPaymentCertificateModel({ ...saved, items: [] })?.lines.length, 2);
  assert.equal(buildPaymentCertificateModel({ ...saved, items: [lines[0]] }), null);
  assert.equal(buildPaymentCertificateModel({ ...saved,
    items: [{ ...lines[0], totalAmount: 35 }, { ...lines[1], totalAmount: 15 }] }), null);
  assert.equal(buildPaymentCertificateModel({ ...saved,
    items: [{ ...lines[0], headNameEn: 'Wrong Tax Head' }, lines[1]] }), null);
  assert.equal(buildPaymentCertificateModel({ ...saved,
    items: [lines[0], { ...lines[1], economicCode: 'WRONG' }] }), null);
  assert.equal(JSON.stringify(saved), original, 'certificate validation must not mutate saved payment');
});

test('certificate refuses a mismatched allocation sum, malformed reference, or incomplete parent', () => {
  assert.equal(buildPaymentCertificateModel({
    ...baseReceipt,
    allocationItems: [{
      taxpayerName: 'Recipient One', taxpayerTin: '2222222222222',
      paymentServiceEn: 'Penalty', paymentServiceBn: 'জরিমানা',
      assessmentYear: '2026-27', amountMinor: 4999,
    }],
  }), null);
  assert.equal(buildPaymentCertificateModel({ ...baseReceipt, paymentTransactionId: 'SIM-TOKEN-123' }), null);
  assert.equal(buildPaymentCertificateModel({ ...baseReceipt, completedAt: undefined }), null);
});

test('Travel Tax certificate keeps one parent and itemized passenger, route, passport, date and totals without preview codes', () => {
  const receipt: ChallanReceipt = {
    ...baseReceipt,
    paymentCategory: 'TRAVEL_TAX',
    challanNo: 'SIM-TOKEN-2a1e',
    payerName: 'SAMPLE FIRST',
    payerTin: 'NON-TIN-PASSENGER',
    taxpayerTin: undefined,
    taxpayerName: undefined,
    isRepresentativePayment: false,
    assessmentYear: '2026-27',
    totalAmount: 1500,
    items: [
      { headId: 155, economicCode: '1-1111-0000-1551', headNameEn: 'Travel tax — SAMPLE FIRST', taxAmount: 1000, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 1000 },
      { headId: 156, economicCode: '1-1111-0000-1551', headNameEn: 'Travel tax — FRIEND SECOND', taxAmount: 500, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 500 },
    ],
    travelDetails: {
      mode: 'LAND',
      departurePort: 'Benapole',
      destination: 'India',
      travelDate: '2026-11-20',
      economicCode: '1-1111-0000-1551',
      passengers: [
        { name: 'SAMPLE FIRST', passportMasked: '••••3456', nationality: 'BD', country: 'Bangladesh', ageBand: 'ADULT', age: 32, amount: 1000 },
        { name: 'FRIEND SECOND', passportMasked: '••••4321', nationality: 'FOREIGN', country: 'India', ageBand: 'CHILD', age: 9, amount: 500 },
      ],
    },
  };
  const model = buildPaymentCertificateModel(receipt);
  assert.ok(model);
  assert.equal(model.certificateReference, 'SK-PC-' + parentId);
  assert.equal(model.paymentReference, parentId);
  assert.equal(model.travel?.departurePort, 'Benapole');
  assert.equal(model.travel?.destination, 'India');
  assert.equal(model.lines.length, 2);
  assert.deepEqual(model.lines.map(line => [line.recipientName, line.passportMasked, line.country, line.amountMinor]), [
    ['SAMPLE FIRST', '••••3456', 'Bangladesh', 100000],
    ['FRIEND SECOND', '••••4321', 'India', 50000],
  ]);
  assert.equal(model.totalMinor, 150000);
  assert.equal(model.paymentReference.includes('SIM'), false);
});

test('disconnected Travel Tax result opens its certificate only for a matching completed local token', () => {
  const previous = process.env.VITE_SUPABASE_DISABLED;
  process.env.VITE_SUPABASE_DISABLED = 'true';
  const nonce = '0df47460-115d-4b25-a6d7-78d9f09a20cc';
  const token = 'SIM-TOKEN-' + nonce;
  const localReceipt: ChallanReceipt = {
    ...baseReceipt,
    id: 'rcpt-trv-' + nonce,
    paymentTransactionId: token,
    tokenNumber: token,
    challanNo: 'SIM-' + nonce,
    paymentCategory: 'TRAVEL_TAX',
    payerName: 'SAMPLE FIRST',
    payerTin: 'NON-TIN-PASSENGER',
    taxpayerTin: undefined,
    taxpayerName: undefined,
    isRepresentativePayment: false,
    totalAmount: 1000,
    gatewayTransactionId: 'SIM-TXN-' + nonce,
    travelDetails: {
      mode: 'LAND',
      departurePort: 'Benapole',
      destination: 'India',
      travelDate: '2026-11-20',
      economicCode: '1-1111-0000-1551',
      passengers: [{ name: 'SAMPLE FIRST', passportMasked: '••••3456', nationality: 'BD',
        country: 'Bangladesh', ageBand: 'ADULT', age: 32, amount: 1000 }],
    },
    items: [{ headId: 155, economicCode: '1-1111-0000-1551',
      headNameEn: 'Travel tax — SAMPLE FIRST', taxAmount: 1000, penaltyAmount: 0,
      surchargeAmount: 0, interestAmount: 0, totalAmount: 1000 }],
  };
  try {
    const model = buildPaymentCertificateModel(localReceipt);
    assert.ok(model);
    assert.equal(model.localPreview, true);
    assert.equal(model.certificateReference, 'SAMPLE-PC-' + token);
    assert.equal(model.lines[0].recipientName, 'SAMPLE FIRST');
    assert.equal(model.lines[0].passportMasked, '••••3456');
    assert.equal(canViewPaymentCertificate(localReceipt), true);

    assert.equal(buildPaymentCertificateModel({ ...localReceipt,
      paymentTransactionId: 'SIM-TOKEN-123' }), null);
    assert.equal(buildPaymentCertificateModel({ ...localReceipt,
      gatewayTransactionId: 'SIM-TXN-123' }), null);
    assert.equal(buildPaymentCertificateModel({ ...localReceipt,
      paymentTransactionId: 'another-local-reference' }), null);
  } finally {
    if (previous === undefined) delete process.env.VITE_SUPABASE_DISABLED;
    else process.env.VITE_SUPABASE_DISABLED = previous;
  }
});



test('Travel Tax certificate refuses plaintext passports and unknown nationality without leaking identity',()=>{
  const src={...baseReceipt,paymentCategory:'TRAVEL_TAX' as const,
    payerTin:'NON-TIN-PASSENGER',payerName:'Recorded Traveller',totalAmount:1000,
    travelDetails:{mode:'LAND' as const,departurePort:'Benapole',destination:'India',
      travelDate:'2026-11-20',economicCode:'1144102',
      passengers:[{name:'Recorded Traveller',passportMasked:'••••3456',
        nationality:'BD' as const,country:'Bangladesh',ageBand:'ADULT' as const,age:34,amount:1000}]},
    items:[{headId:155,economicCode:'1144102',headNameEn:'Travel tax — Recorded Traveller',
      taxAmount:1000,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:1000}],
  };
  assert.equal(buildPaymentCertificateModel(src)?.lines[0].passportMasked,'••••3456');
  const altered=(change:(traveller:typeof src.travelDetails.passengers[0])=>void)=>{
    const copy=structuredClone(src);change(copy.travelDetails.passengers[0]);
    return buildPaymentCertificateModel(copy);
  };
  assert.equal(altered(p=>{p.passportMasked='TEST123456'}),null);
  assert.equal(altered(p=>{p.passportMasked='••••'}),null);
  assert.equal(altered(p=>{p.passportMasked='••••XXXX1234'}),null);
  assert.equal(altered(p=>{p.passportMasked='••••1\n23'}),null);
  assert.equal(altered(p=>{p.passportMasked='••••3-45'})?.lines[0].passportMasked,'••••3-45');
  assert.equal(altered(p=>{p.nationality='UNKNOWN' as 'BD'}),null);
  assert.equal(buildPaymentCertificateModel({...src,travelDetails:{...src.travelDetails,
    passengers:[{...src.travelDetails.passengers[0],nationality:'FOREIGN' as const,country:''}]}}),null);
  assert.equal(src.travelDetails.passengers[0].passportMasked,'••••3456');
});

test('Travel Tax certificate permits itemized zero-rated UNDER5 traveller without exposing passport',()=>{
  const src={...baseReceipt,paymentCategory:'TRAVEL_TAX' as const,
    payerTin:'NON-TIN-PASSENGER',payerName:'Recorded Traveller',totalAmount:1000,
    travelDetails:{mode:'LAND' as const,departurePort:'Benapole',destination:'India',
      travelDate:'2026-11-20',economicCode:'1144102',
      passengers:[{name:'Recorded Traveller',passportMasked:'••••3456',nationality:'BD' as const,
        country:'Bangladesh',ageBand:'ADULT' as const,age:34,amount:1000},
        {name:'Exempt Traveller',passportMasked:'••••1234',nationality:'FOREIGN' as const,
          country:'India',ageBand:'UNDER5' as const,age:4,amount:0}]},
    items:[{headId:155,economicCode:'1144102',headNameEn:'Travel tax — Recorded Traveller',
      taxAmount:1000,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:1000},
      {headId:156,economicCode:'1144102',headNameEn:'Travel tax — Exempt Traveller',
      taxAmount:0,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:0}],
  };
  const model=buildPaymentCertificateModel(src);
  assert.equal(model?.lines.length,2);
  assert.deepEqual(model?.lines.map(x=>x.amountMinor),[100000,0]);
  assert.deepEqual(model?.lines.map(x=>x.passportMasked),['••••3456','••••1234']);
});


test('M07 Travel Tax certificate reconciles each saved passenger with its original accounting head',()=>{
  const original:ChallanReceipt={...baseReceipt,paymentCategory:'TRAVEL_TAX',
    payerTin:'NON-TIN-PASSENGER',payerName:'Adult Traveller',totalAmount:1500,
    travelDetails:{mode:'LAND',departurePort:'Benapole',destination:'India',
      travelDate:'2026-11-20',economicCode:'1144102',passengers:[
        {name:'Adult Traveller',passportMasked:'••••4321',nationality:'BD',
          country:'Bangladesh',ageBand:'ADULT',age:34,amount:1000},
        {name:'Child Traveller',passportMasked:'••••9876',nationality:'FOREIGN',
          country:'India',ageBand:'CHILD',age:9,amount:500}]},
    items:[
      {headId:155,economicCode:'1144102',headNameEn:'Travel tax — Adult Traveller',
        taxAmount:1000,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:1000},
      {headId:156,economicCode:'1144102',headNameEn:'Travel tax — Child Traveller',
        taxAmount:500,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:500}]
  };
  const before=JSON.stringify(original);
  assert.deepEqual(buildPaymentCertificateModel(original)?.lines.map(x=>[x.recipientName,x.amountMinor]),
    [['Adult Traveller',100000],['Child Traveller',50000]]);
  const badLine=(index:number,change:(value:ChallanReceipt['items'][number])=>void)=>{
    const tampered=structuredClone(original);
    change(tampered.items[index]);
    assert.equal(buildPaymentCertificateModel(tampered),null);
    assert.equal(canViewPaymentCertificate(tampered),false);
  };
  badLine(0,head=>{head.headId=156;});
  badLine(0,head=>{head.headNameEn='Travel tax — Child Traveller';});
  badLine(1,head=>{head.economicCode='WRONG';});
  badLine(0,head=>{head.taxAmount=900;});
  badLine(0,head=>{head.penaltyAmount=100;});
  badLine(0,head=>{head.totalAmount=500;});
  const fewer=structuredClone(original);
  fewer.items.pop();
  assert.equal(buildPaymentCertificateModel(fewer),null);
  const legacy={...original,items:[]};
  assert.equal(buildPaymentCertificateModel(legacy)?.lines.length,2,
    'historical allocation-only certificate can still fall back to saved passenger rows');
  assert.equal(JSON.stringify(original),before,'certificate model must not rewrite the source record');
});

test('saved payment certificate action is offered only for a completed, reconciled parent', () => {
  assert.equal(canViewPaymentCertificate(baseReceipt), true);
  assert.equal(canViewPaymentCertificate({ ...baseReceipt, treasuryStatus: 'TREASURY_SCROLLED' }), true);
  assert.equal(canViewPaymentCertificate({ ...baseReceipt, completedAt: undefined }), false);
  assert.equal(canViewPaymentCertificate({ ...baseReceipt, treasuryStatus: 'GATEWAY_PENDING' }), false);
  assert.equal(canViewPaymentCertificate({ ...baseReceipt, paymentTransactionId: 'SIM-TOKEN-123' }), false);
  assert.equal(canViewPaymentCertificate({ ...baseReceipt, totalAmount: 49 }), false);
});

 test('public example certificates preserve fictional amounts without granting server verification or accepting copied sample identities', () => {
  const sample=INITIAL_RECEIPTS[0];
  const model=buildPaymentCertificateModel(sample);
  assert.ok(model);
  assert.equal(model.localPreview,true);
  assert.equal(model.certificateReference,'SAMPLE-PC-'+sample.id);
  assert.equal(model.paymentReference,sample.challanNo);
  assert.equal(model.totalMinor,Math.round(sample.totalAmount*100));
  assert.equal(canViewPaymentCertificate(sample),true);
  assert.equal(canViewPaymentCertificate({...sample}),false);
  assert.equal(buildPaymentCertificateModel({...sample}),null);
});

test('certificate line references keep accounting codes distinct from catalogue source sections across desktop/mobile', () => {
  const unmatched = buildPaymentCertificateModel(baseReceipt);
  assert.ok(unmatched);
  assert.deepEqual(
    formatCertificateLineReferences(unmatched.lines[0], 'en'),
    ['Economic code: 1-1001-0000-1201'],
  );

  const catalogueReceipt: ChallanReceipt = {
    ...baseReceipt,
    items: [{
      headId: 47,
      economicCode: '1-1141-0025-0407',
      headNameEn: 'Penalty for Non-Compliance with Statutory Notice (Section 270)',
      taxAmount: 0,
      penaltyAmount: 50,
      surchargeAmount: 0,
      interestAmount: 0,
      totalAmount: 50,
    }],
  };
  const model = buildPaymentCertificateModel(catalogueReceipt);
  assert.ok(model);
  assert.deepEqual(
    formatCertificateLineReferences(model.lines[0], 'en'),
    ['Section 129', 'Economic code: 1-1141-0025-0407'],
  );
  assert.deepEqual(
    formatCertificateLineReferences(model.lines[0], 'bn'),
    ['Section 129', 'অর্থনৈতিক কোড: 1-1141-0025-0407'],
  );

  // Ambiguous catalogue codes and float artifacts stored in economicCode are never promoted to "Sec." or "Economic code".
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '64' }, 'en'), ['64']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '102' }, 'en'), ['102']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '135' }, 'en'), ['135']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '50A' }, 'en'), ['50A']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '50.0' }, 'en'), ['50.0']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: 'SRO214' }, 'en'), ['SRO214']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '1144102' }, 'en'), ['Economic code: 1144102']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '1144102' }, 'bn'), ['অর্থনৈতিক কোড: 1144102']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: 'UNKNOWN-999' }, 'en'), ['UNKNOWN-999']);
  assert.deepEqual(
    formatCertificateLineReferences({ economicCode: '1-1141-0015-0201', sectionReference: '74' }, 'en'),
    ['Sec. 74', 'Economic code: 1-1141-0015-0201'],
  );

  // Matching text alone without matching headId must never infer a sectionReference.
  const mismatchedHeadIdReceipt: ChallanReceipt = {
    ...catalogueReceipt,
    items: [{ ...catalogueReceipt.items[0], headId: 99999 }],
  };
  const mismatchedModel = buildPaymentCertificateModel(mismatchedHeadIdReceipt);
  assert.ok(mismatchedModel);
  assert.equal(mismatchedModel.lines[0].sectionReference, undefined);
  assert.deepEqual(
    formatCertificateLineReferences(mismatchedModel.lines[0], 'en'),
    ['Economic code: 1-1141-0025-0407'],
  );

  // Unknown numeric/alphanumeric codes and SROs stored in economicCode are preserved without inventing Sec.
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '99999' }, 'en'), ['99999']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '123ABC' }, 'en'), ['123ABC']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '74' }, 'en'), ['74']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '50' }, 'en'), ['50']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '51' }, 'en'), ['51']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '57' }, 'en'), ['57']);
  assert.deepEqual(formatCertificateLineReferences({ economicCode: '52AA(1)(1)' }, 'en'), ['52AA(1)(1)']);
});

test('combined certificate never infers sectionReference from text-only or non-unique allocation matches', () => {
  const combinedReceipt: ChallanReceipt = {
    ...baseReceipt,
    paymentCategory: 'OTHER_TAX_PAYMENT',
    assessmentYear: '2026-27',
    totalAmount: 100,
    items: [
      {
        headId: 47,
        economicCode: '1-1141-0025-0407',
        headNameEn: 'Penalty for Non-Compliance with Statutory Notice (Section 270)',
        taxAmount: 50, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 50,
      },
      {
        headId: 47,
        economicCode: '1-1141-0025-0407',
        headNameEn: 'Penalty for Non-Compliance with Statutory Notice (Section 270)',
        taxAmount: 50, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 50,
      },
    ],
    allocationItems: [
      {
        taxpayerName: 'Recipient One',
        taxpayerTin: '2222222222222',
        paymentServiceEn: 'Penalty for Non-Compliance with Statutory Notice (Section 270)',
        paymentServiceBn: 'বিধিবদ্ধ নোটিশ অমান্যের জরিমানা',
        assessmentYear: '2026-27',
        amountMinor: 5000,
        economicCode: '1-1141-0025-0407',
      },
      {
        taxpayerName: 'Recipient Two',
        taxpayerTin: '3333333333333',
        paymentServiceEn: 'Penalty for Non-Compliance with Statutory Notice (Section 270)',
        paymentServiceBn: 'বিধিবদ্ধ নোটিশ অমান্যের জরিমানা',
        assessmentYear: '2026-27',
        amountMinor: 5000,
        economicCode: '1-1141-0025-0407',
      },
    ],
  };
  const model = buildPaymentCertificateModel(combinedReceipt);
  assert.ok(model);
  assert.equal(model.lines[0].sectionReference, 'Section 129');
  assert.equal(model.lines[1].sectionReference, 'Section 129');

  // If items[0] fails exact headId validation, it never inherits sectionReference from matching text alone.
  const wrongHeadReceipt: ChallanReceipt = {
    ...combinedReceipt,
    items: [
      { ...combinedReceipt.items[0], headId: 99999 },
      combinedReceipt.items[1],
    ],
  };
  const wrongHeadModel = buildPaymentCertificateModel(wrongHeadReceipt);
  assert.ok(wrongHeadModel);
  assert.equal(wrongHeadModel.lines[0].sectionReference, undefined);
  assert.equal(wrongHeadModel.lines[1].sectionReference, 'Section 129');
});

test('certificate preserves exact paisa and rejects invalid parent or line amounts', () => {
  const withAmounts = (parent: number, line: number): ChallanReceipt => ({
    ...baseReceipt,
    totalAmount: parent,
    items: [{ ...baseReceipt.items[0], totalAmount: line, penaltyAmount: line }],
  });
  for (const [amount, minor] of [[50.01, 5001], [0.29, 29], [90071992547409.9, 9007199254740990]]) {
    assert.equal(buildPaymentCertificateModel(withAmounts(amount, amount))?.totalMinor, minor);
  }
  for (const invalid of [50.001, 50.00000001, 1e-8, 90071992547410, -1, NaN, Infinity, '50' as unknown as number]) {
    assert.equal(buildPaymentCertificateModel(withAmounts(invalid, 50)), null);
    assert.equal(buildPaymentCertificateModel(withAmounts(50, invalid)), null);
    assert.equal(canViewPaymentCertificate(withAmounts(invalid, invalid)), false);
  }
});

test('Travel Tax certificate exposes 2026-27 assessment year on parent-linked and disconnected previews without altering passenger line travel dates', () => {
  const linkedTravel: ChallanReceipt = {
    ...baseReceipt,
    paymentCategory: 'TRAVEL_TAX',
    challanNo: 'TRV-2026-0001',
    payerName: 'SAMPLE FIRST',
    payerTin: 'NON-TIN-PASSENGER',
    taxpayerTin: undefined,
    taxpayerName: undefined,
    isRepresentativePayment: false,
    assessmentYear: '2026-27',
    totalAmount: 1000,
    items: [
      { headId: 155, economicCode: '1144102', headNameEn: 'Travel tax — SAMPLE FIRST', taxAmount: 1000, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 1000 },
    ],
    travelDetails: {
      mode: 'LAND',
      departurePort: 'Benapole',
      destination: 'India',
      travelDate: '2026-11-20',
      economicCode: '1144102',
      passengers: [
        { name: 'SAMPLE FIRST', passportMasked: '••••3456', nationality: 'BD', country: 'Bangladesh', ageBand: 'ADULT', age: 32, amount: 1000 },
      ],
    },
  };
  const linkedModel = buildPaymentCertificateModel(linkedTravel);
  assert.ok(linkedModel);
  assert.deepEqual(linkedModel.assessmentYears, ['2026-27']);
  assert.equal(linkedModel.lines[0].assessmentYear, undefined);
  assert.equal(linkedModel.travel?.travelDate, '2026-11-20');

  const previous = process.env.VITE_SUPABASE_DISABLED;
  process.env.VITE_SUPABASE_DISABLED = 'true';
  try {
    const nonce = '1df47460-115d-4b25-a6d7-78d9f09a20dd';
    const token = 'SIM-TOKEN-' + nonce;
    const localTravel: ChallanReceipt = {
      ...linkedTravel,
      id: 'rcpt-trv-' + nonce,
      paymentTransactionId: token,
      tokenNumber: token,
      challanNo: 'SIM-' + nonce,
      gatewayTransactionId: 'SIM-TXN-' + nonce,
    };
    const localModel = buildPaymentCertificateModel(localTravel);
    assert.ok(localModel);
    assert.deepEqual(localModel.assessmentYears, ['2026-27']);
    assert.equal(localModel.lines[0].assessmentYear, undefined);

    const blankYearModel = buildPaymentCertificateModel({ ...linkedTravel, assessmentYear: '' });
    assert.ok(blankYearModel);
    assert.deepEqual(blankYearModel.assessmentYears, []);
  } finally {
    if (previous === undefined) delete process.env.VITE_SUPABASE_DISABLED;
    else process.env.VITE_SUPABASE_DISABLED = previous;
  }
});

test('groupCertificateLinesByTaxpayer groups multi-allocation lines by taxpayer, computes exact subtotals, and preserves jurisdiction and order', () => {
  const groups = groupCertificateLinesByTaxpayer([
    {
      recipientName: 'Md. Arif Rahman',
      recipientTin: '1111111111111',
      taxCircle: 'Circle 01',
      taxRange: 'Range 01',
      taxZone: 'Zone 01',
      descriptionEn: 'Sec. 68A — Advance tax',
      descriptionBn: 'ধারা ৬৮ক — অগ্রিম কর',
      assessmentYear: '2026-27',
      amountMinor: 80000,
    },
    {
      recipientName: 'User 8',
      recipientTin: '8888888888888',
      taxCircle: 'Circle 08',
      taxRange: 'Range 08',
      taxZone: 'Zone 08',
      descriptionEn: 'Sec. 68B — Motor car tax',
      descriptionBn: 'ধারা ৬৮খ — মোটরগাড়ি কর',
      assessmentYear: '2026-27',
      amountMinor: 50000,
    },
    {
      recipientName: 'Md. Arif Rahman',
      recipientTin: '1111111111111',
      descriptionEn: 'Sec. 68A — Advance tax',
      descriptionBn: 'ধারা ৬৮ক — অগ্রিম কর',
      assessmentYear: '2027-28',
      amountMinor: 90000,
    },
  ]);

  assert.equal(groups.length, 2);
  assert.equal(groups[0].recipientName, 'Md. Arif Rahman');
  assert.equal(groups[0].recipientTin, '1111111111111');
  assert.equal(groups[0].taxCircle, 'Circle 01');
  assert.equal(groups[0].taxRange, 'Range 01');
  assert.equal(groups[0].taxZone, 'Zone 01');
  assert.equal(groups[0].lines.length, 2);
  assert.equal(groups[0].subtotalMinor, 170000);

  assert.equal(groups[1].recipientName, 'User 8');
  assert.equal(groups[1].lines.length, 1);
  assert.equal(groups[1].subtotalMinor, 50000);
});



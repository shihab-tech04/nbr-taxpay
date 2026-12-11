import { V11_PAYMENT_OPTIONS } from '../../../data/v11PaymentOptions';
import { demoTaxpayerFixtureForTin } from '../../../data/demoTaxpayerCatalogue';
import { formatSourceHeadSection } from '../../../data/v11SourceHeads';
import { makeSingleRecipientSnapshot, singleRecipientFields } from '../../../contracts/singleRecipientPaymentIdentity';
import { parseGuestAmount, parseGuestMinorUnits } from '../../../services/guestAmount';
import { fitsCombinedAllocationCapacity, MAX_COMBINED_ALLOCATIONS } from '../../../services/otherTaxCombinedPayment';
import { resolvePaymentPartyIdentity } from '../../../services/paymentPartyIdentity';
import { normaliseReceiptEmail } from '../../../services/receiptEmail';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import { getStorySessionId, type StoryPaymentInput } from '../../../services/simulatedPaymentStory';
import type { PaymentAccountProfile } from '../../../services/paymentAccountProfile';
import type { PaymentBeneficiaryPrefill } from '../../../services/taxState';
import { RETURN_HEAD_ID } from '../../../services/taxWithReturnContract';
import type { V11GuestNotice } from '../../../services/v11GuestInput';
import type { ChallanReceipt, PaymentCategory, PaymentLineItem } from '../../../types/tax';
import {
  OTHER_TAX_YEARS,
  isOtherTaxHeadEligible,
  otherTaxAllocationHead,
  otherTaxAllocationTotal,
  type OtherTaxAllocation,
  type OtherTaxTaxpayer,
} from '../OtherTaxBatchComposer';

export function parseInitialConfirmedTins(initialBeneficiary?: PaymentBeneficiaryPrefill): Record<string, string> {
  if (!initialBeneficiary?.parallelSource) return {};
  return Object.fromEntries(
    [
      { id: 'primary', tin: initialBeneficiary.tin },
      ...(initialBeneficiary.additional ?? []).map(person => ({ id: 'parallel-' + person.tin, tin: person.tin })),
    ]
      .filter(person => lookupSampleTaxpayer(person.tin)?.tin === person.tin)
      .map(person => [person.id, person.tin]),
  );
}

export function parseInitialOtherTaxLines(
  initialBeneficiary: PaymentBeneficiaryPrefill | undefined,
  unifiedFlow: boolean,
): OtherTaxAllocation[] {
  if (
    !initialBeneficiary?.parallelSource ||
    !Array.isArray(initialBeneficiary.parallelAllocations) ||
    !fitsCombinedAllocationCapacity(initialBeneficiary.parallelAllocations.length)
  ) {
    return [];
  }
  const allowed = new Set([initialBeneficiary.tin, ...(initialBeneficiary.additional ?? []).map(p => p.tin)]);
  const seen = new Set<string>();
  return initialBeneficiary.parallelAllocations
    .filter(line => {
      const key = line.taxpayerTin + ':' + line.headId + ':' + line.assessmentYear;
      if (
        !allowed.has(line.taxpayerTin) ||
        seen.has(key) ||
        !(isOtherTaxHeadEligible(line.headId) || (unifiedFlow && line.headId === RETURN_HEAD_ID)) ||
        !OTHER_TAX_YEARS.some(year => year === line.assessmentYear) ||
        (parseGuestAmount(line.amount) ?? 0) <= 0
      ) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .map(line => ({
      id: crypto.randomUUID(),
      taxpayerId: line.taxpayerTin === initialBeneficiary.tin ? 'primary' : 'parallel-' + line.taxpayerTin,
      headId: line.headId,
      assessmentYear: line.assessmentYear,
      amount: line.amount,
    }));
}

export function parseRestoredOtherTaxLines(
  rawLines: unknown,
  usedSeedIds: readonly string[],
): OtherTaxAllocation[] {
  const restoredLines = Array.isArray(rawLines)
    ? rawLines
        .filter((line): line is OtherTaxAllocation =>
          Boolean(
            line &&
              typeof (line as OtherTaxAllocation).taxpayerId === 'string' &&
              typeof (line as OtherTaxAllocation).headId === 'number' &&
              typeof (line as OtherTaxAllocation).assessmentYear === 'string' &&
              typeof (line as OtherTaxAllocation).amount === 'string',
          ),
        )
        .slice(0, MAX_COMBINED_ALLOCATIONS)
    : [];
  const usedIds = new Set<string>(usedSeedIds);
  return restoredLines.map(line => {
    let id =
      typeof line.id === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(line.id) &&
      !usedIds.has(line.id)
        ? line.id
        : crypto.randomUUID();
    while (usedIds.has(id)) id = crypto.randomUUID();
    usedIds.add(id);
    return { ...line, id };
  });
}

export function formatPreviewHeadLabel(
  head: (typeof V11_PAYMENT_OPTIONS)[number] | undefined,
  language: 'en' | 'bn',
): string {
  if (!head) return '—';
  const name = head.id === RETURN_HEAD_ID
    ? language === 'bn' ? 'রিটার্নসহ কর' : 'Tax with Return'
    : language === 'bn' ? head.nameBn : head.nameEn;
  return `${formatSourceHeadSection(head.economicCode, 'source-section')} — ${name}`;
}

export function resolvePreviewJurisdiction(
  tin: string,
  signedInProfile: PaymentAccountProfile | null,
  language: 'en' | 'bn',
): { zone: string; circle: string; range: string } {
  const profile = signedInProfile?.tin === tin ? signedInProfile : null;
  const fixture = profile ? null : demoTaxpayerFixtureForTin(tin);
  const unavailable = language === 'bn' ? 'পাওয়া যায়নি' : 'Not available';
  return {
    zone: profile?.taxZone || fixture?.jurisdiction.taxZone || unavailable,
    circle: profile?.taxCircle || fixture?.jurisdiction.taxCircle || unavailable,
    range: profile?.taxRange || fixture?.jurisdiction.taxRange || unavailable,
  };
}

export function buildGuestPaymentDraftSubmission(params: {
  attemptId: string;
  now: string;
  category: PaymentCategory;
  isWithholdingMode: boolean;
  otherBatch: boolean;
  unifiedFlow: boolean;
  forSelf: boolean | null;
  taxpayerTin: string;
  accountName: string;
  ownAccountTax: boolean;
  sampleTaxpayer: { tin: string; nameEn: string; nameBn: string } | null;
  otherTaxpayerName: string;
  effectivePayerName: string;
  signedInAccount: boolean;
  signedInProfile: PaymentAccountProfile | null;
  confirmedWalkInPayer: { tin: string; nameEn: string; nameBn: string } | null;
  language: 'en' | 'bn';
  assessmentYear: string;
  receiptPhone: string;
  effectiveReceiptEmail: string;
  verifiedReference: V11GuestNotice | null;
  paymentRemarks: string;
  taxZone: string;
  taxCircle: string;
  incomeTaxType: 'NON_COMPANY' | 'COMPANY' | null;
  selectedHeads: (typeof V11_PAYMENT_OPTIONS)[number][];
  headAmount: (headId: number) => number;
  otherTaxLines: OtherTaxAllocation[];
  batchTaxpayers: OtherTaxTaxpayer[];
  totalAmount: number;
  storyAmountMinor: bigint;
  paymentChannel: 'NOW' | 'OTC';
  paymentMethod: NonNullable<ChallanReceipt['paymentMethod']>;
  sourcePaymentId: string | null;
  sourceAllocationIds: string[];
}): { receipt: ChallanReceipt; payload: StoryPaymentInput; lineItems: PaymentLineItem[] } {
  const {
    attemptId,
    now,
    category,
    isWithholdingMode,
    otherBatch,
    unifiedFlow,
    forSelf,
    taxpayerTin,
    accountName,
    ownAccountTax,
    sampleTaxpayer,
    otherTaxpayerName,
    effectivePayerName,
    signedInAccount,
    signedInProfile,
    confirmedWalkInPayer,
    language,
    assessmentYear,
    receiptPhone,
    effectiveReceiptEmail,
    verifiedReference,
    paymentRemarks,
    taxZone,
    taxCircle,
    incomeTaxType,
    selectedHeads,
    headAmount,
    otherTaxLines,
    batchTaxpayers,
    totalAmount,
    storyAmountMinor,
    paymentChannel,
    paymentMethod,
    sourcePaymentId,
    sourceAllocationIds,
  } = params;

  const paymentNoticeReference =
    verifiedReference?.tin === taxpayerTin && verifiedReference.category === category ? verifiedReference.reference : '';
  const lineItems: PaymentLineItem[] = otherBatch
    ? otherTaxLines.map(line => {
        const head =
          line.headId === RETURN_HEAD_ID && unifiedFlow
            ? V11_PAYMENT_OPTIONS.find(option => option.id === RETURN_HEAD_ID)
            : otherTaxAllocationHead(line.headId);
        if (!head) throw new Error('INVALID_COMBINED_HEAD');
        const amount = otherTaxAllocationTotal([line]) || 0;
        const taxpayer = batchTaxpayers.find(person => person.id === line.taxpayerId)!;
        return {
          headId: head.id,
          economicCode: head.economicCode,
          headNameEn: head.nameEn,
          serviceCode: head.category,
          isWithholding: head.isWithholding,
          taxAmount: head.category === 'PENALTY' ? 0 : amount,
          penaltyAmount: head.category === 'PENALTY' ? amount : 0,
          surchargeAmount: 0,
          interestAmount: 0,
          totalAmount: amount,
          note: `Allocation: taxpayer TIN ${taxpayer.tin}; AY ${line.assessmentYear}`,
        };
      })
    : selectedHeads.map(head => {
        const amount = headAmount(head.id);
        return {
          headId: head.id,
          economicCode: head.economicCode,
          headNameEn: head.nameEn,
          taxAmount: category === 'PENALTY' ? 0 : amount,
          penaltyAmount: category === 'PENALTY' ? amount : 0,
          surchargeAmount: 0,
          interestAmount: 0,
          totalAmount: amount,
          note:
            [paymentNoticeReference && `NBR reference: ${paymentNoticeReference}`, !isWithholdingMode && `Income tax type: ${incomeTaxType}`]
              .filter(Boolean)
              .join(' · ') || undefined,
        };
      });

  const recipientName = ownAccountTax
    ? accountName
    : sampleTaxpayer
      ? language === 'bn'
        ? sampleTaxpayer.nameBn
        : sampleTaxpayer.nameEn
      : forSelf
        ? ''
        : otherTaxpayerName.trim();
  const paymentParty = resolvePaymentPartyIdentity({
    isSelf: forSelf === true,
    recipientTin: taxpayerTin,
    recipientName,
    accountName: ownAccountTax ? accountName : undefined,
    payerName: effectivePayerName,
    payerTin:
      otherBatch && forSelf === false && !signedInAccount && confirmedWalkInPayer
        ? confirmedWalkInPayer.tin
        : signedInProfile?.tin,
    combinedPayment: otherBatch,
  });
  const recordedRecipient = otherBatch ? null : makeSingleRecipientSnapshot(taxpayerTin, paymentParty.taxpayerName ?? 'TIN ' + taxpayerTin);
  const recordedRecipientFields = recordedRecipient ? singleRecipientFields(recordedRecipient) : {};
  const receipt: ChallanReceipt = {
    id: `rcpt-${Date.now()}`,
    taxEventId: `SIM-EVENT-${attemptId}`,
    paymentTransactionId: `SIM-PAYMENT-${attemptId}`,
    challanNo: `SIM-${attemptId}`,
    tokenNumber: `SIM-TOKEN-${attemptId}`,
    paymentCategory: category,
    assessmentYear: otherBatch && otherTaxLines.length !== 1 ? 'Multiple years' : otherBatch ? otherTaxLines[0].assessmentYear : assessmentYear,
    payerName: paymentParty.payerName,
    payerTin: paymentParty.payerTin,
    taxpayerTin,
    taxpayerName: paymentParty.taxpayerName,
    receiptMobile: receiptPhone,
    receiptEmail: normaliseReceiptEmail(effectiveReceiptEmail),
    noticeReference: paymentNoticeReference || undefined,
    paymentRemarks: paymentRemarks || undefined,
    isRepresentativePayment: forSelf !== true,
    representativeTin: undefined,
    taxZone,
    taxCircle,
    ...recordedRecipientFields,
    isWithholding: isWithholdingMode || category === 'SOURCE_TAX_DEPOSIT',
    deducteeTin: undefined,
    deducteeName: undefined,
    items: lineItems,
    totalAmount,
    paymentMethod,
    gatewayTransactionId: `SIM-TXN-${attemptId}`,
    treasuryStatus: 'INITIATED',
    taxCreditStatus: isWithholdingMode || category === 'SOURCE_TAX_DEPOSIT' ? 'NOT_APPLICABLE' : 'PENDING_RECONCILIATION',
    createdAt: now,
    isSimulatedDemo: true,
  };
  const payload: StoryPaymentInput = {
    idempotencyKey: attemptId,
    sessionId: getStorySessionId(),
    service: category,
    amountMinor: Number(storyAmountMinor),
    details: {
      receiptReference: receipt.challanNo,
      ...(sourcePaymentId ? { sourcePaymentId } : {}),
      ...(sourcePaymentId && sourceAllocationIds.length ? { sourceAllocationIds } : {}),
      taxpayerTin,
      payerName: receipt.payerName,
      payerTin: receipt.payerTin,
      payerMode: forSelf === true ? 'SELF' : 'OTHER',
      assessmentYear,
      ...(receipt.taxpayerName ? { taxpayerName: receipt.taxpayerName } : {}),
      taxZone,
      taxCircle,
      ...recordedRecipientFields,
      receiptMobile: receiptPhone,
      receiptEmail: normaliseReceiptEmail(effectiveReceiptEmail),
      noticeReference: paymentNoticeReference,
      ...(receipt.paymentRemarks ? { paymentRemarks: receipt.paymentRemarks } : {}),
      ...(receipt.paymentRemarks ? { challanRemarks: receipt.paymentRemarks } : {}),
      incomeTaxType,
      isWithholding: isWithholdingMode,
      paymentChannel,
      paymentMethod,
      lines: lineItems,
      ...(otherBatch
        ? {
            allocations: otherTaxLines.map(line => {
              const taxpayer = batchTaxpayers.find(person => person.id === line.taxpayerId)!;
              return {
                taxpayerTin: taxpayer.tin,
                taxpayerName: taxpayer.name,
                headId: line.headId,
                assessmentYear: line.assessmentYear,
                amountMinor: Number(parseGuestMinorUnits(line.amount)),
              };
            }),
          }
        : {}),
      totalAmount,
      taxCreditStatus: receipt.taxCreditStatus,
      receiptSnapshot: { ...receipt, treasuryStatus: 'GATEWAY_SUCCESS' },
    },
  };
  return { receipt, payload, lineItems };
}

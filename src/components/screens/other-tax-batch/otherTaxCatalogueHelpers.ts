import { BLOCKED_HEAD_IDS } from '../../../data/paymentHeads';
import { V11_PAYMENT_OPTIONS } from '../../../data/v11PaymentOptions';
import { V11_SOURCE_HEADS } from '../../../data/v11SourceHeads';
import { openDisconnectedDemoRepository } from '../../../services/disconnectedDemoRepository';
import { rankDisconnectedFrequentTaxHeads } from '../../../services/disconnectedFrequentTaxHeads';
import { parseGuestAmount, sumGuestAmounts } from '../../../services/guestAmount';
import { rankFrequentTaxHeads, type FrequentTaxHead } from '../../../services/paymentFrequentCategories';
import { activePreviewSession } from '../../../services/previewAccountSession';
import { getDemoStoryPaymentHistory, type SimulationUser } from '../../../services/simulatedPaymentsApi';
import { getAccountStoryPayments } from '../../../services/story1AccountPaymentHistory';
import { RETURN_HEAD_ID } from '../../../services/taxWithReturnContract';

export type OtherTaxTaxpayer = { id: string; tin: string; name: string };
export type OtherTaxAllocation = {
  id: string;
  taxpayerId: string;
  headId: number;
  assessmentYear: string;
  amount: string;
};

export const OTHER_TAX_YEARS = ['2027-28', '2026-27', '2025-26', '2024-25'] as const;

export const GROUP_ORDER = [
  'Advance Tax',
  'Tax against Demand',
  'Penalty',
  'Appellate Tribunal',
  'Others',
  'Source Tax',
] as const;

export const liability = V11_SOURCE_HEADS.filter(
  head =>
    head.active &&
    head.purpose !== 'return' &&
    head.grpEn !== 'Tax with Return' &&
    (head.journey === 'LIABILITY' || head.journey === 'WITHHOLDING')
);

export type OtherTaxSourceHead = (typeof V11_SOURCE_HEADS)[number];

export const grouped = GROUP_ORDER.map(name => ({
  name,
  rows: liability.filter(head => head.grpEn === name),
}));

export const returnHead = V11_SOURCE_HEADS.find(
  head => head.id === RETURN_HEAD_ID && head.purpose === 'return' && head.map === 'MAPPED'
);

const sourceOptions = new Map(V11_PAYMENT_OPTIONS.map(head => [head.id, head]));

export const disconnectedDemoModeEnabled = () =>
  (
    (import.meta.env?.VITE_SUPABASE_DISABLED ??
      (typeof process === 'undefined' ? undefined : process.env.VITE_SUPABASE_DISABLED)) ??
    ''
  )
    .trim()
    .toLowerCase() === 'true';

export const otherTaxAllocationAmount = (line: OtherTaxAllocation) => parseGuestAmount(line.amount);
export const otherTaxAllocationTotal = (lines: OtherTaxAllocation[]) =>
  lines.length ? sumGuestAmounts(lines.map(item => item.amount)) : 0;
export const otherTaxAllocationHead = (id: number) => sourceOptions.get(id);

export const isOtherTaxHeadEligible = (id: number) => {
  const source = liability.find(head => head.id === id);
  return (
    !!source &&
    source.map === 'MAPPED' &&
    !BLOCKED_HEAD_IDS.includes(id) &&
    sourceOptions.get(id)?.status === 'ACTIVE'
  );
};

export async function fetchFrequentTaxCategoryHeads(params: {
  disconnectedDemoMode: boolean;
  disconnectedPreviewId: string | null;
  disconnectedSessionIdentity: string;
  userId?: string;
  previewAccountId?: string;
}): Promise<FrequentTaxHead[]> {
  const {
    disconnectedDemoMode,
    disconnectedPreviewId,
    disconnectedSessionIdentity,
    userId,
    previewAccountId,
  } = params;

  const catalogue = new Map(
    V11_PAYMENT_OPTIONS.filter(
      head => isOtherTaxHeadEligible(head.id) || (Boolean(returnHead) && head.id === RETURN_HEAD_ID)
    ).map(head => [head.id, head.economicCode] as const)
  );

  if (disconnectedDemoMode) {
    const profileId = disconnectedPreviewId;
    const expectedSession = activePreviewSession();
    const expectedIdentity =
      profileId && expectedSession
        ? profileId + '|' + expectedSession.paymentSessionId + '|' + expectedSession.capability
        : '';
    if (
      !profileId ||
      !expectedSession ||
      expectedSession.profileId !== profileId ||
      expectedIdentity !== disconnectedSessionIdentity
    ) {
      throw new Error('Disconnected demo account changed.');
    }
    const repository = openDisconnectedDemoRepository(() => {
      const active = activePreviewSession();
      return active?.profileId === profileId &&
        active.paymentSessionId === expectedSession.paymentSessionId &&
        active.capability === expectedSession.capability
        ? { kind: 'account' as const, id: profileId as SimulationUser }
        : null;
    });
    return rankDisconnectedFrequentTaxHeads(repository.payerHistory(), catalogue);
  }

  if (!userId && previewAccountId) {
    const rows = await getDemoStoryPaymentHistory(previewAccountId as SimulationUser, 'payer');
    return rankFrequentTaxHeads(
      rows.filter(row => row.payer === previewAccountId && row.simulationOnly === true),
      catalogue
    );
  }

  const rows = await getAccountStoryPayments(userId!, { claimPending: false });
  return rankFrequentTaxHeads(
    rows.map(row => ({
      state: row.status === 'SIMULATED_SUCCESS' ? 'SIMULATED' : row.status,
      createdAt: row.createdAt,
      allocations: Array.isArray(row.details.receiptLines)
        ? row.details.receiptLines
        : Array.isArray(row.details.lines)
          ? row.details.lines
          : [],
    })),
    catalogue
  );
}

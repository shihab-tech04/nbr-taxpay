import {parseSingleRecipientSnapshot} from '../contracts/singleRecipientPaymentIdentity';
import type { ChallanReceipt, CorrectionRequest, PaymentLineItem, ReceiptAllocationItem } from '../types/tax';

export type HistoricalCorrectionSource = Readonly<{
  reference: string;
  year: string;
  amount: number;
  title: string;
}>;

export type ResolvedCorrectionAttribution = Readonly<{
  allocations: readonly ReceiptAllocationItem[];
  contextualAllocationIndex: number;
  invalidContextualAllocation: boolean;
  requiresAllocation: boolean;
  selectedIndex: number;
  selectedAllocation: ReceiptAllocationItem | undefined;
  pendingAllocation: boolean;
  sourceTin: string;
  sourceTaxpayerName: string;
  currentAY: string;
  currentCircle: string;
  currentHeadCode: string;
}>;

const cleanField = (value: string | undefined | null): string => {
  const trimmed = (value ?? '').trim();
  return !trimmed || trimmed === '—' ? '' : trimmed;
};

const lineMatchesAllocation = (line: PaymentLineItem | undefined, allocation: ReceiptAllocationItem): boolean => {
  if (!line) return false;
  const lineMinor = Math.round(line.totalAmount * 100);
  if (lineMinor !== allocation.amountMinor) return false;
  const lineHead = cleanField(line.headNameEn);
  const allocHead = cleanField(allocation.paymentServiceEn);
  return Boolean(lineHead && allocHead && lineHead === allocHead);
};

const resolveVerifiedHeadCode = (
  receipt: ChallanReceipt | undefined,
  allocation: ReceiptAllocationItem | undefined,
  allocationsLength: number,
): string => {
  if (!receipt) return '';
  if (allocation) {
    // 1. Prefer authoritative allocation-level economic code directly.
    const directCode = cleanField(allocation.economicCode);
    if (directCode) return directCode;

    // 2. Never rely on positional array index matching (e.g. reusable[selectedIndex]).
    // Accept a fallback code only when ALL matching accounting lines across eligible
    // arrays have non-empty codes and unanimously agree on one single economic code.
    const matchingLines = [
      ...(receipt.reusableAccountingLines ?? []),
      ...(receipt.items ?? []),
    ].filter((line) => lineMatchesAllocation(line, allocation));

    if (matchingLines.length === 0) return '';

    const matchedCodes = new Set<string>();
    for (const line of matchingLines) {
      const code = cleanField(line.economicCode);
      if (!code) return '';
      matchedCodes.add(code);
    }
    return matchedCodes.size === 1 ? [...matchedCodes][0] : '';
  }

  // Parent-only payment (0 allocations): authoritative only if a single item exists.
  if (allocationsLength === 0 && receipt.items?.length === 1) {
    return cleanField(receipt.items[0]?.economicCode);
  }
  return '';
};

const parentMatchesSingleAllocationIdentity = (
  receipt: ChallanReceipt,
  allocation: ReceiptAllocationItem,
): boolean => {
  const parentTin = cleanField(receipt.taxpayerTin);
  const allocTin = cleanField(allocation.taxpayerTin);
  return !parentTin || (Boolean(allocTin) && parentTin === allocTin);
};

const resolveAuthoritativeAY = (
  receipt: ChallanReceipt | undefined,
  allocation: ReceiptAllocationItem | undefined,
  allocations: readonly ReceiptAllocationItem[],
): string => {
  if (!receipt) return '';
  const rawParent = cleanField(receipt.assessmentYear);
  const singleParentAY = rawParent && !rawParent.includes(',') ? rawParent : '';
  if (allocation) {
    const directAY = cleanField(allocation.assessmentYear);
    if (directAY && !directAY.includes(',')) return directAY;
    // Multi-allocation receipts must never guess a missing allocation AY from parent.
    if (allocations.length !== 1) return '';
    return parentMatchesSingleAllocationIdentity(receipt, allocation) ? singleParentAY : '';
  }
  return allocations.length === 0 ? singleParentAY : '';
};

const resolveAuthoritativeCircle = (
  receipt: ChallanReceipt | undefined,
  allocation: ReceiptAllocationItem | undefined,
  allocations: readonly ReceiptAllocationItem[],
): string => {
  if (!receipt) return '';
  const single=receipt.recipientIdentitySnapshot;
  if(single!==undefined){
    const recorded=parseSingleRecipientSnapshot(single);
    if(!recorded||recorded.taxpayerTin!==receipt.taxpayerTin||recorded.taxpayerName!==receipt.taxpayerName||
       receipt.taxCircle!==(recorded.taxCircle??'—')||
       allocations.some(item=>item.taxpayerTin!==recorded.taxpayerTin)||
       (allocation&&allocation.taxpayerTin!==recorded.taxpayerTin))return '';
    return recorded.taxCircle??'';
  }
  const rawParent = cleanField(receipt.taxCircle);
  const singleParentCircle = rawParent && !rawParent.includes(',') ? rawParent : '';
  const parentTin = cleanField(receipt.taxpayerTin);
  const payerTin = cleanField(receipt.payerTin);
  if (allocation?.jurisdictionSource === 'UNAVAILABLE') return '';
  if (allocation) {
    const directCircle = cleanField(allocation.taxCircle);
    if (directCircle && !directCircle.includes(',')) return directCircle;
    if (allocations.length !== 1 || cleanField(allocation.taxpayerTin) !== parentTin) return '';
  } else if (allocations.length !== 0) return '';
  // Only an unambiguous recorded self-payment may supply parent jurisdiction.
  if (!/^\d{12,13}$/.test(parentTin) || (payerTin && payerTin !== parentTin) ||
      receipt.isRepresentativePayment ||
      Math.max(receipt.items?.length ?? 0, receipt.reusableAccountingLines?.length ?? 0) > 1) return '';
  return singleParentCircle;
};

export function resolveCorrectionSourceAttribution(params: {
  selectedReceipt: ChallanReceipt | undefined;
  selectedHistorical: HistoricalCorrectionSource | undefined;
  contextualAllocationId: string;
  allocationIndexInput: string;
}): ResolvedCorrectionAttribution {
  const { selectedReceipt, selectedHistorical, contextualAllocationId, allocationIndexInput } = params;
  const allocations = selectedReceipt?.allocationItems ?? [];
  const trimmedContextualId = contextualAllocationId.trim();
  const contextualAllocationIndex =
    selectedReceipt && trimmedContextualId
      ? allocations.findIndex((a) => Boolean(a.allocationId) && a.allocationId === trimmedContextualId)
      : -1;
  const invalidContextualAllocation = Boolean(
    !selectedHistorical && selectedReceipt && trimmedContextualId && contextualAllocationIndex === -1,
  );
  const requiresAllocation = allocations.length > 1;

  let selectedIndex = -1;
  if (!selectedHistorical && selectedReceipt && !invalidContextualAllocation) {
    if (contextualAllocationIndex >= 0) {
      selectedIndex = contextualAllocationIndex;
    } else if (allocations.length === 1) {
      selectedIndex = 0;
    } else if (requiresAllocation && /^(0|[1-9]\d*)$/.test(allocationIndexInput.trim())) {
      const parsed = Number(allocationIndexInput.trim());
      if (Number.isSafeInteger(parsed) && parsed >= 0 && parsed < allocations.length) {
        selectedIndex = parsed;
      }
    }
  }

  const selectedAllocation = selectedIndex >= 0 ? allocations[selectedIndex] : undefined;
  const pendingAllocation = Boolean(!selectedHistorical && !invalidContextualAllocation && requiresAllocation && !selectedAllocation);

  if (selectedHistorical) {
    return {
      allocations: [],
      contextualAllocationIndex: -1,
      invalidContextualAllocation: false,
      requiresAllocation: false,
      selectedIndex: -1,
      selectedAllocation: undefined,
      pendingAllocation: false,
      sourceTin: '',
      sourceTaxpayerName: '',
      currentAY: cleanField(selectedHistorical.year),
      currentCircle: '',
      currentHeadCode: '',
    };
  }

  if (!selectedReceipt || invalidContextualAllocation || pendingAllocation) {
    return {
      allocations,
      contextualAllocationIndex,
      invalidContextualAllocation,
      requiresAllocation,
      selectedIndex,
      selectedAllocation,
      pendingAllocation,
      sourceTin: '',
      sourceTaxpayerName: '',
      currentAY: '',
      currentCircle: '',
      currentHeadCode: '',
    };
  }

  // Exact display/submission TIN parity: when an allocation is selected, bind
  // strictly to that allocation's own source TIN without falling back to the
  // parent receipt. Parent TIN is authoritative only for parent-only payments.
  const sourceTin = selectedAllocation
    ? cleanField(selectedAllocation.taxpayerTin)
    : allocations.length === 0
      ? cleanField(selectedReceipt.taxpayerTin)
      : '';
  const sourceTaxpayerName = selectedAllocation
    ? cleanField(selectedAllocation.taxpayerName)
    : allocations.length === 0
      ? cleanField(selectedReceipt.taxpayerName)
      : '';

  const currentAY = resolveAuthoritativeAY(selectedReceipt, selectedAllocation, allocations);
  const currentCircle = resolveAuthoritativeCircle(selectedReceipt, selectedAllocation, allocations);
  const currentHeadCode = resolveVerifiedHeadCode(
    selectedReceipt,
    selectedAllocation,
    allocations.length,
  );

  return {
    allocations,
    contextualAllocationIndex,
    invalidContextualAllocation,
    requiresAllocation,
    selectedIndex,
    selectedAllocation,
    pendingAllocation,
    sourceTin,
    sourceTaxpayerName,
    currentAY,
    currentCircle,
    currentHeadCode,
  };
}

export function filterOwnedLocalCorrections(params: {
  corrections: readonly CorrectionRequest[];
  visibleReceipts: readonly ChallanReceipt[];
  ownerTin?: string;
  scopedAllocationId?: string | null;
}): CorrectionRequest[] {
  const { corrections, visibleReceipts, ownerTin = '', scopedAllocationId = null } = params;
  const cleanOwnerTin = cleanField(ownerTin);
  const cleanScopedAllocationId = cleanField(scopedAllocationId);

  const isOwnerAuthorized = (r: ChallanReceipt, targetTin: string): boolean =>
    !cleanOwnerTin || cleanField(r.payerTin) === cleanOwnerTin || targetTin === cleanOwnerTin;

  return corrections.filter((c) => {
    const challan = cleanField(c.challanNo);
    const caseTin = cleanField(c.taxpayerTin);
    if (!challan || !caseTin) return false;

    return visibleReceipts.some((r) => {
      if (cleanField(r.challanNo) !== challan) return false;
      const allocations = r.allocationItems ?? [];

      // If scoped to a specific disconnected recipient allocation, only records
      // explicitly targeting that exact allocation and its TIN are visible.
      if (cleanScopedAllocationId) {
        if (cleanField(c.targetAllocationId) !== cleanScopedAllocationId) return false;
        const matched = allocations.find((a) => cleanField(a.allocationId) === cleanScopedAllocationId);
        const allocTin = cleanField(matched?.taxpayerTin);
        return Boolean(matched && allocTin === caseTin && isOwnerAuthorized(r, allocTin));
      }

      if (cleanField(c.targetAllocationId)) {
        const matched = allocations.find((a) => cleanField(a.allocationId) === cleanField(c.targetAllocationId));
        const allocTin = cleanField(matched?.taxpayerTin);
        return Boolean(matched && allocTin === caseTin && isOwnerAuthorized(r, allocTin));
      }

      if (typeof c.targetAllocationIndex === 'number' && Number.isSafeInteger(c.targetAllocationIndex)) {
        const matched = allocations[c.targetAllocationIndex];
        const allocTin = cleanField(matched?.taxpayerTin);
        return Boolean(matched && allocTin === caseTin && isOwnerAuthorized(r, allocTin));
      }

      // Parent-only local correction (no target allocation recorded).
      if (allocations.length === 0) {
        const receiptTin = cleanField(r.taxpayerTin);
        const payerTin = cleanField(r.payerTin);
        return (
          (receiptTin === caseTin && isOwnerAuthorized(r, receiptTin)) ||
          (Boolean(cleanOwnerTin) && payerTin === cleanOwnerTin && payerTin === caseTin)
        );
      }

      // Legacy untargeted local record on a single-allocation receipt where TIN matches that allocation.
      if (allocations.length === 1) {
        const allocTin = cleanField(allocations[0]?.taxpayerTin);
        return allocTin === caseTin && isOwnerAuthorized(r, allocTin);
      }

      return false;
    });
  });
}

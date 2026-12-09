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
  selectedIndex: number,
  allocationsLength: number,
): string => {
  if (!receipt) return '';
  if (allocation) {
    const directCode = cleanField(allocation.economicCode);
    if (directCode) return directCode;

    // Only accept a reusable accounting line when its proven 1-to-1 invariant
    // (amountMinor + exact headNameEn) reconciles to the selected allocation.
    const reusable = receipt.reusableAccountingLines;
    if (reusable && selectedIndex >= 0 && selectedIndex < reusable.length) {
      const candidate = reusable[selectedIndex];
      const code = cleanField(candidate?.economicCode);
      if (code && lineMatchesAllocation(candidate, allocation)) {
        return code;
      }
    }

    // Never assume items[selectedIndex] matches allocations[selectedIndex] from
    // equal array lengths alone. Bind only when matching accounting lines
    // unambiguously agree on one economic code for this allocation.
    const items = receipt.items ?? [];
    const matchedCodes = new Set(
      items
        .filter((item) => lineMatchesAllocation(item, allocation))
        .map((item) => cleanField(item.economicCode))
        .filter(Boolean),
    );
    if (matchedCodes.size === 1) {
      return [...matchedCodes][0];
    }
    return '';
  }

  // Parent-only payment (0 allocations): authoritative only if a single item exists.
  if (allocationsLength === 0 && receipt.items?.length === 1) {
    return cleanField(receipt.items[0]?.economicCode);
  }
  return '';
};

const resolveAuthoritativeParentAY = (
  receipt: ChallanReceipt | undefined,
  allocations: readonly ReceiptAllocationItem[],
): string => {
  const rawParent = cleanField(receipt?.assessmentYear);
  if (!rawParent || rawParent.includes(',')) return '';
  if (allocations.length <= 1) return rawParent;
  const distinctAllocationYears = new Set(
    allocations.map((a) => cleanField(a.assessmentYear)).filter(Boolean),
  );
  return distinctAllocationYears.size === 0 ||
    (distinctAllocationYears.size === 1 && distinctAllocationYears.has(rawParent))
    ? rawParent
    : '';
};

const resolveAuthoritativeCircle = (
  receipt: ChallanReceipt | undefined,
  allocation: ReceiptAllocationItem | undefined,
  allocations: readonly ReceiptAllocationItem[],
): string => {
  if (!receipt) return '';
  if (allocation) {
    const directCircle = cleanField(allocation.taxCircle);
    if (directCircle) return directCircle;
    // If any allocation carries per-allocation circle provenance, never guess
    // from the parent receipt for an allocation whose circle is missing.
    if (allocations.some((item) => Boolean(cleanField(item.taxCircle)))) {
      return '';
    }
    const parentCircle = cleanField(receipt.taxCircle);
    return parentCircle && !parentCircle.includes(',') ? parentCircle : '';
  }
  const parentCircle = cleanField(receipt.taxCircle);
  return parentCircle && !parentCircle.includes(',') ? parentCircle : '';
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

  const parentAuthoritativeAY = resolveAuthoritativeParentAY(selectedReceipt, allocations);
  const currentAY = selectedAllocation
    ? cleanField(selectedAllocation.assessmentYear) || parentAuthoritativeAY
    : parentAuthoritativeAY;

  const currentCircle = resolveAuthoritativeCircle(selectedReceipt, selectedAllocation, allocations);
  const currentHeadCode = resolveVerifiedHeadCode(
    selectedReceipt,
    selectedAllocation,
    selectedIndex,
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
        return Boolean(matched && cleanField(matched.taxpayerTin) === caseTin);
      }

      if (cleanField(c.targetAllocationId)) {
        const matched = allocations.find((a) => cleanField(a.allocationId) === cleanField(c.targetAllocationId));
        return Boolean(matched && cleanField(matched.taxpayerTin) === caseTin);
      }

      if (typeof c.targetAllocationIndex === 'number' && Number.isSafeInteger(c.targetAllocationIndex)) {
        const matched = allocations[c.targetAllocationIndex];
        return Boolean(matched && cleanField(matched.taxpayerTin) === caseTin);
      }

      // Parent-only local correction (no target allocation recorded).
      if (allocations.length === 0) {
        const receiptTin = cleanField(r.taxpayerTin);
        const payerTin = cleanField(r.payerTin);
        return receiptTin === caseTin || (Boolean(cleanOwnerTin) && payerTin === cleanOwnerTin && payerTin === caseTin);
      }

      // Legacy untargeted local record on a single-allocation receipt where TIN matches that allocation.
      if (allocations.length === 1) {
        return cleanField(allocations[0]?.taxpayerTin) === caseTin;
      }

      return false;
    });
  });
}

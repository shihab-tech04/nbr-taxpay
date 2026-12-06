import type {SimulationAllocation, SimulationTransaction, SimulationUser} from '../contracts/paymentSimulationContract';

export type PreviewDashboardRow = {
  id: string;
  date: string;
  amountMinor: bigint;
  allocations: SimulationAllocation[];
  payer: SimulationUser;
  role: 'payer' | 'recipient';
};

export type PreviewDashboardProjection = {
  years: string[];
  payerRows: PreviewDashboardRow[];
  receivedRows: PreviewDashboardRow[];
  journeyRows: PreviewDashboardRow[];
  payerTotal: bigint;
  receivedTotal: bigint;
  overviewTotal: bigint;
  overviewMode: 'payer' | 'recipient' | 'empty';
  completedCount: number;
  selfTotal: bigint;
  paidForOthersTotal: bigint;
  largestShare: number;
};

export function normalizeDashboardYear(year: string): string {
  const match = /^(20\d{2})-(\d{2})$/.exec(year);
  return match ? match[1] + '-20' + match[2] : year;
}

/** Fail closed if either scoped history response leaks another owner's records.
 * Payer rows must belong to profileId as payer; beneficiary rows must either
 * have profileId as payer (self-payment echoed by mock/backend) or contain an
 * allocation explicitly addressed to profileId. */
export function assertPreviewDashboardOwnerScope(
  profileId: SimulationUser,
  payerTransactions: readonly SimulationTransaction[],
  beneficiaryTransactions: readonly SimulationTransaction[],
): void {
  if (payerTransactions.some(t => t.payer !== profileId || t.simulationOnly !== true)) {
    throw new Error('Dashboard owner mismatch');
  }
  if (beneficiaryTransactions.some(t =>
    t.simulationOnly !== true ||
    (t.payer !== profileId && !t.allocations.some(a => a.beneficiary === profileId))
  )) {
    throw new Error('Dashboard owner mismatch');
  }
}

/** Pure owner-scoped projection for PreviewDashboardBento.
 * - Keeps facilitator payments (payerRows) and received allocations (receivedRows)
 *   strictly separated so facilitator totals are never conflated with recipient credits.
 * - For multi-beneficiary transactions, a recipient sees ONLY their own allocation.
 * - Deduplicates repeated transaction IDs so overlapping payer/beneficiary feeds
 *   never double-count totals or timeline entries. */
export function projectPreviewDashboard(
  profileId: SimulationUser,
  year: string,
  payerTransactions: readonly SimulationTransaction[],
  beneficiaryTransactions: readonly SimulationTransaction[],
  baseYears: readonly string[],
): PreviewDashboardProjection {
  const payerSeen = new Set<string>();
  const uniquePayer: SimulationTransaction[] = [];
  for (const tx of payerTransactions) {
    if (tx.payer !== profileId || payerSeen.has(tx.transactionId)) continue;
    payerSeen.add(tx.transactionId);
    uniquePayer.push(tx);
  }

  const receivedSeen = new Set<string>();
  const uniqueReceived: SimulationTransaction[] = [];
  for (const tx of beneficiaryTransactions) {
    if (tx.payer === profileId || payerSeen.has(tx.transactionId) || receivedSeen.has(tx.transactionId)) continue;
    receivedSeen.add(tx.transactionId);
    uniqueReceived.push(tx);
  }

  const years = [...new Set([
    '2026-2027',
    ...baseYears.map(normalizeDashboardYear),
    ...uniquePayer.flatMap(t => t.allocations.map(a => normalizeDashboardYear(a.assessmentYear))),
    ...uniqueReceived.flatMap(t => t.allocations
      .filter(a => a.beneficiary === profileId)
      .map(a => normalizeDashboardYear(a.assessmentYear))),
  ])].filter(value => /^20\d{2}-20\d{2}$/.test(value)).sort((a, b) => b.localeCompare(a));

  const payerRows: PreviewDashboardRow[] = uniquePayer
    .filter(t => t.state === 'SIMULATED')
    .map(t => {
      const allocations = t.allocations.filter(a =>
        normalizeDashboardYear(a.assessmentYear) === year &&
        Number.isSafeInteger(a.amountMinor) && a.amountMinor > 0
      );
      return {
        id: t.transactionId,
        date: t.createdAt,
        amountMinor: allocations.reduce((sum, a) => sum + BigInt(a.amountMinor), 0n),
        allocations,
        payer: t.payer,
        role: 'payer' as const,
      };
    })
    .filter(row => row.amountMinor > 0n)
    .sort((a, b) => b.date.localeCompare(a.date));

  const receivedRows: PreviewDashboardRow[] = uniqueReceived
    .filter(t => t.state === 'SIMULATED')
    .map(t => {
      // Recipient isolation: include ONLY allocations addressed to profileId.
      const allocations = t.allocations.filter(a =>
        a.beneficiary === profileId &&
        normalizeDashboardYear(a.assessmentYear) === year &&
        Number.isSafeInteger(a.amountMinor) && a.amountMinor > 0
      );
      return {
        id: t.transactionId,
        date: t.createdAt,
        amountMinor: allocations.reduce((sum, a) => sum + BigInt(a.amountMinor), 0n),
        allocations,
        payer: t.payer,
        role: 'recipient' as const,
      };
    })
    .filter(row => row.amountMinor > 0n)
    .sort((a, b) => b.date.localeCompare(a.date));

  const payerTotal = payerRows.reduce((sum, row) => sum + row.amountMinor, 0n);
  const receivedTotal = receivedRows.reduce((sum, row) => sum + row.amountMinor, 0n);
  const overviewMode: 'payer' | 'recipient' | 'empty' =
    payerRows.length > 0 ? 'payer' : receivedRows.length > 0 ? 'recipient' : 'empty';
  const overviewTotal = overviewMode === 'recipient' ? receivedTotal : payerTotal;

  const journeyRows = [...payerRows, ...receivedRows].sort((a, b) => b.date.localeCompare(a.date));

  const payerAllocations = payerRows.flatMap(row => row.allocations);
  const selfTotal = payerAllocations
    .filter(a => a.beneficiary === profileId)
    .reduce((sum, a) => sum + BigInt(a.amountMinor), 0n);
  const paidForOthersTotal = payerTotal - selfTotal;

  const distributionAllocations = overviewMode === 'recipient'
    ? receivedRows.flatMap(row => row.allocations)
    : payerAllocations;
  const categoryAmounts = new Map<string, bigint>();
  for (const item of distributionAllocations) {
    categoryAmounts.set(item.category, (categoryAmounts.get(item.category) ?? 0n) + BigInt(item.amountMinor));
  }
  const mainCategory = [...categoryAmounts.values()].reduce((a, b) => (a > b ? a : b), 0n);
  const largestShare = overviewTotal > 0n ? Number((mainCategory * 10000n) / overviewTotal) / 100 : 0;

  return {
    years,
    payerRows,
    receivedRows,
    journeyRows,
    payerTotal,
    receivedTotal,
    overviewTotal,
    overviewMode,
    completedCount: journeyRows.length,
    selfTotal,
    paidForOthersTotal,
    largestShare,
  };
}

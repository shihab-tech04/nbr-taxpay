import type { AccountActivityOverviewSnapshot } from '../AccountActivitySummary';
import {
  formatDashboardChartMoney,
  projectDashboardChartRecords,
  serviceForCategory,
  type DashboardChartRecord,
} from '../dashboardBentoAnalytics';
import { buildHeroServiceSlices, type SharedDashboardServiceSlice } from '../DashboardSharedComposition';
import { simulationCategoryLabels } from '../../../contracts/paymentSimulationContract';
import { DEMO_USERS, type DemoUserId } from '../../../data/demoUsers';
import { sampleTinForUserNumber } from '../../../data/sampleTinSuggestions';
import { normalizeDashboardYear } from '../../../services/previewDashboardProjection';
import { maskTinForDisplay } from '../../../services/tinDisplay';
import { formatUiDateOnly } from '../../../utils/timeFormat';
import type { ChallanReceipt, Language } from '../../../types/tax';

export type AuthenticatedOverviewMode = 'payer' | 'recipient' | 'empty';

export interface AuthenticatedOverviewModel {
  ownerTin: string;
  linked: boolean;
  overviewMode: AuthenticatedOverviewMode;
  heroTotalMinor: bigint;
  heroServices: SharedDashboardServiceSlice[];
  chartRecords: DashboardChartRecord[];
  hasPayerData: boolean;
  heroStatusText: string;
  journeyItems: AccountActivityOverviewSnapshot['completedTransactions'];
}

export function buildAuthenticatedOverviewModel(
  snapshot: AccountActivityOverviewSnapshot,
  language: Language,
  visibleName: string,
): AuthenticatedOverviewModel {
  const tr = (en: string, bangla: string) => (language === 'bn' ? bangla : en);
  const ownerTin = snapshot.profileId
    ? sampleTinForUserNumber(Number(snapshot.profileId.slice(4))) ?? ''
    : '';
  const linked = snapshot.phase === 'linked' && Boolean(snapshot.profileId);
  const overviewMode: AuthenticatedOverviewMode = !linked
    ? 'empty'
    : snapshot.payerTotalMinor > 0n
      ? 'payer'
      : snapshot.receivedTotalMinor > 0n
        ? 'recipient'
        : 'empty';
  const heroTotalMinor =
    overviewMode === 'recipient'
      ? snapshot.receivedTotalMinor
      : overviewMode === 'payer'
        ? snapshot.payerTotalMinor
        : 0n;
  const sourceRows =
    overviewMode === 'recipient'
      ? snapshot.yearTransactions.filter(
          (tx) =>
            tx.state === 'SIMULATED' &&
            tx.payer !== snapshot.profileId &&
            tx.allocations.some((a) => a.beneficiary === snapshot.profileId),
        )
      : snapshot.completedTransactions;

  const byCategory = new Map<string, bigint>();
  for (const tx of sourceRows) {
    const allocs =
      overviewMode === 'recipient'
        ? tx.allocations.filter((a) => a.beneficiary === snapshot.profileId)
        : tx.allocations;
    for (const alloc of allocs) {
      if (!Number.isSafeInteger(alloc.amountMinor) || alloc.amountMinor <= 0) continue;
      byCategory.set(alloc.category, (byCategory.get(alloc.category) ?? 0n) + BigInt(alloc.amountMinor));
    }
  }

  const heroServices: SharedDashboardServiceSlice[] =
    linked && heroTotalMinor > 0n
      ? buildHeroServiceSlices(
          [...byCategory.entries()].map(([cat, amountMinor]) => ({
            key: cat,
            label: simulationCategoryLabels[cat as keyof typeof simulationCategoryLabels]?.[language] ?? cat,
            amountMinor,
          })),
          language,
          formatDashboardChartMoney,
        )
      : [];

  const chartRecords: DashboardChartRecord[] = [];
  if (linked && snapshot.profileId) {
    for (const tx of snapshot.completedTransactions) {
      const byCat = new Map<string, typeof tx.allocations>();
      for (const alloc of tx.allocations) {
        if (!Number.isSafeInteger(alloc.amountMinor) || alloc.amountMinor <= 0) continue;
        byCat.set(alloc.category, [...(byCat.get(alloc.category) ?? []), alloc]);
      }
      const txReceipts: ChallanReceipt[] = [];
      let groupMinor = 0;
      for (const [cat, allocs] of byCat.entries()) {
        const categoryCode = cat as ChallanReceipt['paymentCategory'];
        const catMinor = allocs.reduce((sum, a) => sum + a.amountMinor, 0);
        groupMinor += catMinor;
        txReceipts.push({
          id: tx.id,
          paymentTransactionId: `${tx.transactionId}::${cat}`,
          challanNo: tx.id,
          tokenNumber: '—',
          paymentCategory: categoryCode,
          assessmentYear: [...new Set(allocs.map((a) => a.assessmentYear))].join(', '),
          payerName: visibleName || snapshot.profileId,
          payerTin: ownerTin,
          taxpayerTin: ownerTin,
          taxZone: '',
          taxCircle: '',
          isRepresentativePayment: allocs.some((a) => a.beneficiary !== snapshot.profileId),
          isWithholding: categoryCode === 'SOURCE_TAX_DEPOSIT',
          items: [],
          allocationItems: allocs.map((a) => {
            const userMatch = /^user(\d+)$/.exec(a.beneficiary);
            const savedMatch = /^SAVED_TIN:([0-9]{12,13})$/.exec(a.beneficiary);
            const aliasTin = userMatch
              ? sampleTinForUserNumber(Number(userMatch[1])) ?? undefined
              : savedMatch?.[1];
            const demoTin = userMatch && Object.hasOwn(DEMO_USERS, a.beneficiary)
              ? DEMO_USERS[a.beneficiary as DemoUserId].tin
              : undefined;
            const resolvedTin = aliasTin ?? demoTin;
            const savedPerson = snapshot.people.find(
              (p) => (aliasTin && p.tin === aliasTin) || (demoTin && p.tin === demoTin),
            );
            const finalTin = savedPerson?.tin ?? resolvedTin;
            const resolvedName = savedPerson?.display_name?.trim()
              ? savedPerson.display_name.trim()
              : finalTin
                ? `${tr('Taxpayer TIN ', 'করদাতার টিআইএন ')}${maskTinForDisplay(finalTin)}`
                : '';
            return {
              taxpayerName: resolvedName,
              ...(finalTin ? { taxpayerTin: finalTin } : {}),
              paymentServiceEn: simulationCategoryLabels[a.category]?.en ?? a.category,
              paymentServiceBn: simulationCategoryLabels[a.category]?.bn ?? a.category,
              assessmentYear: a.assessmentYear,
              amountMinor: a.amountMinor,
            };
          }),
          totalAmount: catMinor / 100,
          paymentMethod: 'SIMULATED',
          gatewayTransactionId: tx.transactionId,
          treasuryStatus: 'INITIATED',
          taxCreditStatus: 'PENDING_RECONCILIATION',
          createdAt: tx.createdAt,
          isSimulatedDemo: true,
        });
      }
      if (txReceipts.length) {
        const txYears = [...new Set(tx.allocations.map((a) => normalizeDashboardYear(a.assessmentYear)).filter(Boolean))];
        chartRecords.push({
          id: tx.transactionId,
          year: txYears[0] || snapshot.selectedYearLong,
          kind: serviceForCategory(
            (byCat.keys().next().value ?? 'OTHER_TAX_PAYMENT') as ChallanReceipt['paymentCategory'],
          ),
          amount: groupMinor / 100,
          state: 'POSTED',
          sql: { receipts: txReceipts },
        });
      }
    }
  }

  const analyticsProjection = projectDashboardChartRecords(
    chartRecords,
    snapshot.selectedYearLong,
    'recorded',
    snapshot.people.map((p) => ({
      tin: p.tin,
      tag: p.tag,
      relationship: p.relationship,
      display_name: p.display_name,
    })),
    ownerTin,
  );
  const hasPayerData = analyticsProjection.totalMinor > 0n;
  const latestTx = overviewMode === 'recipient' ? snapshot.latestReceivedTx : snapshot.latestPayerTx;

  const heroStatusText =
    snapshot.phase === 'error'
      ? tr(
          'Payment records could not be loaded. Refresh to retry.',
          'পেমেন্ট রেকর্ড লোড করা যায়নি। আবার চেষ্টা করতে হালনাগাদ করুন।',
        )
      : snapshot.phase === 'loading'
        ? tr('Loading your recorded payment activity…', 'আপনার পেমেন্ট কার্যক্রম লোড হচ্ছে…')
        : overviewMode === 'empty'
          ? !linked
            ? tr(
                'No payment profile is linked to this application account.',
                'এই অ্যাপ অ্যাকাউন্টে কোনো পেমেন্ট প্রোফাইল সংযুক্ত নেই।',
              )
            : tr(
                'No completed payments have been recorded for this assessment year.',
                'এই করবর্ষে কোনো সম্পন্ন পেমেন্ট রেকর্ড নেই।',
              )
          : latestTx
            ? (overviewMode === 'recipient'
                ? tr('Latest allocation paid on your behalf', 'আপনার পক্ষে সর্বশেষ বরাদ্দ')
                : tr('Latest payment activity', 'সর্বশেষ পেমেন্ট')) +
              ': ' +
              formatDashboardChartMoney(
                BigInt(
                  overviewMode === 'recipient'
                    ? latestTx.allocations
                        .filter((a) => a.beneficiary === snapshot.profileId)
                        .reduce((s, a) => s + a.amountMinor, 0)
                    : latestTx.amountMinor,
                ),
                language,
              ) +
              ' · ' +
              formatUiDateOnly(latestTx.createdAt, language, { timeZone: 'UTC' })
            : tr('Recorded scenario payment activity', 'নথিভুক্ত সিনারিও পেমেন্ট কার্যক্রম');

  const journeyItems =
    snapshot.completedTransactions.length > 0 ? snapshot.completedTransactions : sourceRows;

  return {
    ownerTin,
    linked,
    overviewMode,
    heroTotalMinor,
    heroServices,
    chartRecords,
    hasPayerData,
    heroStatusText,
    journeyItems,
  };
}

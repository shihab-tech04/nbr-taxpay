import type { ChallanReceipt, Language } from '../../../types/tax';
import type { Beneficiary } from '../../../services/beneficiaries';
import type { OwnedStoryPayment } from '../../../services/story1AccountPaymentHistory';
import { makeConfirmedReceipt } from '../../../services/confirmedPaymentCertificate';
import { reuseLegacySingleHeadPayment, reuseRecordedPayment, type PaymentReuse } from '../../../services/paymentReuse';
import { DEMO_USERS } from '../../../data/demoUsers';
import { compareActivityNewestFirst } from '../../../services/activityYearScope';
import { paymentTagGroupForTin, type PaymentTagGroup } from '../../../services/beneficiaryPaymentTags';
import { taxTypeFromExplicitServiceLabel } from '../../../services/ledgerRecordedTaxType';
import {
  canonicalPaymentStatusLabel,
  type CanonicalPaymentStatus,
} from '../../../services/paymentStatusLifecycle';
import type { TaxAccountEvent } from '../EventBasedTaxLedger';
import { matchesDashboardChartDrilldown, type DashboardChartService, type DashboardChartSource } from '../dashboardBentoAnalytics';
import {
  STORY_EVENTS,
  STORY_KIND_LABELS,
  STORY_STATE_LABELS,
  STORY_TAX_YEARS,
  normalizeStoryAY,
  storyYearSummary,
  type StoryKind,
  type StoryRecordItem,
  type StoryState,
} from './storyFixture';

export function buildSqlActivityRows(sqlPayments: OwnedStoryPayment[]): StoryRecordItem[] {
  const records = sqlPayments.map((payment) => {
    let receipt: ChallanReceipt | null = null;
    try {
      receipt = makeConfirmedReceipt(payment);
    } catch {
      /* Do not infer missing allocations. */
    }
    return { payment, receipt };
  });
  const grouped = new Map<string, typeof records>();
  for (const entry of records) {
    const id = entry.receipt?.batchId ?? entry.payment.id;
    grouped.set(id, [...(grouped.get(id) ?? []), entry]);
  }
  return [...grouped]
    .map(([id, items]) => {
      const first = items[0].payment;
      const rowReceipts = items.flatMap((entry) => (entry.receipt ? [entry.receipt] : []));
      const rowYears = [
        ...new Set(
          items
            .flatMap((entry) => [
              ...(entry.receipt?.allocationItems?.map((x) => x.assessmentYear) ?? []),
              entry.receipt?.assessmentYear ?? '',
              typeof entry.payment.details.assessmentYear === 'string' ? entry.payment.details.assessmentYear : '',
            ])
            .flatMap((value) => value.split(',').map(normalizeStoryAY))
            .filter((value) => /^20\d{2}-20\d{2}$/.test(value)),
        ),
      ];
      let reuse: PaymentReuse | null = null;
      try {
        const sourceSnapshotsVerified = items.every(({ payment }) => {
          const snapshot = payment.details.receiptSnapshot;
          return (
            Boolean(snapshot) &&
            typeof snapshot === 'object' &&
            !Array.isArray(snapshot) &&
            (snapshot as Record<string, unknown>).paymentCategory === payment.service &&
            Array.isArray((snapshot as Record<string, unknown>).items) &&
            typeof (snapshot as Record<string, unknown>).totalAmount === 'number' &&
            Math.round(((snapshot as Record<string, unknown>).totalAmount as number) * 100) === payment.amountMinor
          );
        });
        if (sourceSnapshotsVerified && rowReceipts.length === items.length) {
          reuse = reuseRecordedPayment(rowReceipts, 'user1', DEMO_USERS.user1.tin, id);
        }
      } catch {
        /* Old records checked separately. */
      }
      if (!reuse && items.length === 1) {
        try {
          reuse = reuseLegacySingleHeadPayment(first, 'user1', DEMO_USERS.user1.tin);
        } catch {
          /* Disabled. */
        }
      }
      const service = first.service
        .replaceAll('_', ' ')
        .toLowerCase()
        .replace(/(^|\s)\S/g, (word) => word.toUpperCase());
      const minor = items.reduce((total, entry) => total + entry.payment.amountMinor, 0);
      const rowKind: StoryKind =
        first.service === 'TRAVEL_TAX'
          ? 'travel'
          : first.service === 'SOURCE_TAX_DEPOSIT'
            ? 'tds'
            : first.service === 'ADVANCE_TAX'
              ? 'ait'
              : 'income';
      return {
        id: `recorded-${id}`,
        ref: id,
        year: rowYears[0] ?? '—',
        years: rowYears.length ? rowYears : ['—'],
        date: first.createdAt.slice(0, 10),
        occurredAt: first.createdAt,
        kind: rowKind,
        amount: minor / 100,
        state: 'POSTED' as const,
        title: service,
        typeLabel: service,
        detail: 'SQL-recorded simulated payment',
        channel: 'Recorded simulated payment',
        sql: { receipts: rowReceipts, reuse },
      };
    })
    .sort(compareActivityNewestFirst);
}

export function filterUser1HistoryRows(params: {
  historyScoped: StoryRecordItem[];
  historyYear: string;
  dashboardHistorySource: DashboardChartSource | 'all';
  dashboardHistoryService: DashboardChartService | 'all';
  dashboardHistoryCompletedOnly: boolean;
  beneficiaryFilter: string;
  paymentTagFilter: 'all' | PaymentTagGroup | 'own';
  tagLoadState: 'loading' | 'ready' | 'error';
  savedTagPeople: Beneficiary[];
  kind: StoryKind | 'all';
  status: CanonicalPaymentStatus | 'all';
  monthFilter: string;
  reviewFilter: StoryState[] | null;
  query: string;
  language: Language;
  resolveStatus: (item: StoryRecordItem) => CanonicalPaymentStatus;
  transactionBeneficiaries: (item: StoryRecordItem) => Array<{ name: string; tin: string; tag?: string | null; heads: string[]; assessmentYears: string[] }>;
  payerName: (item: StoryRecordItem) => string;
}): StoryRecordItem[] {
  const needle = params.query.trim().toLocaleLowerCase();
  return params.historyScoped
    .filter((x) => {
      const people = params.transactionBeneficiaries(x);
      const resolvedStatus = params.resolveStatus(x);
      const hasSqlAllocations = Boolean(x.sql?.receipts?.some((receipt) => (receipt.allocationItems?.length ?? 0) > 0));
      const needsAllocationMatch =
        params.dashboardHistoryService !== 'all' ||
        (hasSqlAllocations && (params.beneficiaryFilter !== 'all' || params.paymentTagFilter !== 'all')) ||
        (params.dashboardHistorySource !== 'all' && (params.beneficiaryFilter !== 'all' || params.paymentTagFilter !== 'all'));
      const allocationMatch =
        !needsAllocationMatch ||
        (params.historyYear === 'all' ? (x.years ?? [x.year]) : [params.historyYear]).some((ay) =>
          matchesDashboardChartDrilldown(
            x,
            ay,
            x.sql ? 'recorded' : 'example',
            params.savedTagPeople,
            DEMO_USERS.user1.tin,
            params.dashboardHistoryService,
            params.beneficiaryFilter === 'all' ? undefined : params.beneficiaryFilter,
            params.paymentTagFilter === 'all' ? undefined : params.paymentTagFilter,
          ),
        );
      const matchesTag = (group: PaymentTagGroup | 'own') => {
        if (group === 'own') return people.some((person) => person.tin === DEMO_USERS.user1.tin);
        return people.length ? people.some((person) => paymentTagGroupForTin(person.tin, params.savedTagPeople) === group) : group === 'unassigned';
      };
      const searchFields = [
        x.ref,
        x.title,
        x.challan || '',
        x.detail,
        x.typeLabel || '',
        canonicalPaymentStatusLabel(resolvedStatus, params.language),
        canonicalPaymentStatusLabel(resolvedStatus, 'en'),
        params.payerName(x),
        ...people.flatMap((p) => [p.name, p.tin, p.tag || '', ...p.heads, ...p.assessmentYears]),
      ];
      return (
        (params.dashboardHistorySource === 'all' || (params.dashboardHistorySource === 'recorded') === Boolean(x.sql)) &&
        allocationMatch &&
        (!params.dashboardHistoryCompletedOnly || (x.state === 'POSTED' && (Boolean(x.sql) || ['income', 'ait', 'travel'].includes(x.kind)))) &&
        (params.kind === 'all' || params.kind === x.kind) &&
        (params.status === 'all' || params.status === resolvedStatus) &&
        (params.monthFilter === 'all' || x.date.startsWith(params.monthFilter)) &&
        (!params.reviewFilter || params.reviewFilter.includes(x.state)) &&
        (params.beneficiaryFilter === 'all' || people.some((person) => person.tin === params.beneficiaryFilter)) &&
        (params.paymentTagFilter === 'all' || (params.tagLoadState === 'ready' && matchesTag(params.paymentTagFilter))) &&
        searchFields.join(' ').toLocaleLowerCase().includes(needle)
      );
    })
    .sort(compareActivityNewestFirst);
}

export function exportUser1HistoryCsv(params: {
  filtered: StoryRecordItem[];
  historyYear: string;
  transactionBeneficiaries: (item: StoryRecordItem) => Array<{ name: string; tin: string; tag?: string | null; heads: string[] }>;
  payerName: (item: StoryRecordItem) => string;
  resolveStatus?: (item: StoryRecordItem) => CanonicalPaymentStatus;
  tr: (en: string, bn: string) => string;
}) {
  const clean = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [
    ['Record source', 'Reference', 'Assessment year', 'Kind', 'Amount ৳', 'Status', 'Event date', 'Challan sample', 'Paid by', 'Paid for', 'Beneficiary TINs', 'Beneficiary tags', 'Tax heads'],
    ...params.filtered.map((x) => {
      const recipients = params.transactionBeneficiaries(x);
      return [
        x.sql ? 'SQL-RECORDED SIMULATION' : 'NOT GOVERNMENT DATA',
        x.ref,
        x.year,
        x.kind,
        x.amount,
        params.resolveStatus ? canonicalPaymentStatusLabel(params.resolveStatus(x), 'en') : x.state,
        x.date,
        x.challan || '',
        params.payerName(x),
        recipients.map((p) => p.name).join('; '),
        recipients.map((p) => p.tin).join('; '),
        recipients.map((p) => p.tag || params.tr('Not saved', 'সংরক্ষিত নেই')).join('; '),
        recipients.flatMap((p) => p.heads).join('; '),
      ];
    }),
  ]
    .map((x) => x.map(clean).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${lines}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `Sohojkor_user1_SYNTHETIC_${params.historyYear}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildScenarioLedgerEvents(tr: (en: string, bn: string) => string): TaxAccountEvent[] {
  return STORY_TAX_YEARS.flatMap((assessment) => {
    let running = assessment.liability * 100;
    const opening: TaxAccountEvent = {
      id: `OPEN-${assessment.year}`,
      occurredAt: `${assessment.year.slice(0, 4)}-07-01T00:00:00Z`,
      code: 'LIABILITY_CREATED',
      title: tr('Opening liability', 'প্রাথমিক করদায়'),
      assessmentYear: assessment.year,
      component: tr('Income tax', 'আয়কর'),
      amountMinor: running,
      effectMinor: running,
      balanceAfterMinor: running,
      actor: 'System',
      source: 'Account scenario',
      taxEventId: `OPEN-${assessment.year}`,
      reference: `LIABILITY-${assessment.year}`,
      status: 'Recorded',
      reason: tr('Opening assessment-year liability.', 'করবর্ষের প্রাথমিক দায়।'),
    };
    const lines = STORY_EVENTS.filter((item) => item.year === assessment.year).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const entries = lines.map((item) => {
      const accepted = item.state === 'POSTED' && ['tds', 'ait', 'income'].includes(item.kind);
      const effect = accepted ? -item.amount * 100 : null;
      if (effect !== null) running += effect;
      const code =
        item.kind === 'tds'
          ? `TDS_${item.state}`
          : item.kind === 'ait'
            ? `ADVANCE_TAX_${item.state}`
            : item.kind === 'refund'
              ? `REFUND_${item.state}`
              : item.kind === 'adjustment'
                ? `CORRECTION_${item.state}`
                : item.kind === 'travel'
                  ? `TRAVEL_TAX_${item.state}`
                  : `PAYMENT_${item.state}`;
      return {
        id: item.id,
        occurredAt: `${item.date}T00:00:00Z`,
        code,
        title: item.title,
        assessmentYear: item.year,
        component: tr(...STORY_KIND_LABELS[item.kind]),
        amountMinor: item.amount * 100,
        effectMinor: effect,
        balanceAfterMinor: running,
        actor: 'System',
        source: item.channel,
        taxEventId: item.id,
        paymentId: ['income', 'ait', 'travel'].includes(item.kind) ? item.ref : undefined,
        challanNo: item.challan,
        reference: item.ref,
        status: tr(...STORY_STATE_LABELS[item.state]),
        reason: item.detail,
        linkedReferences: [item.ref, ...(item.challan ? [item.challan] : [])],
      } satisfies TaxAccountEvent;
    });
    return [opening, ...entries];
  });
}

export function buildSqlLedgerEvents(
  sqlRows: StoryRecordItem[],
  bn: boolean,
  language: Language,
  tr: (en: string, bn: string) => string,
  resolveStatus?: (row: StoryRecordItem) => CanonicalPaymentStatus,
): TaxAccountEvent[] {
  return sqlRows.flatMap((row) => {
    const rowReceipts = row.sql?.receipts ?? [];
    const resolvedStatus: CanonicalPaymentStatus = resolveStatus ? resolveStatus(row) : 'RECORDED';
    const lines = rowReceipts.flatMap((receipt) =>
      (receipt.allocationItems ?? []).map((line, index) => ({
        id: `${receipt.paymentTransactionId}:${index}`,
        year: normalizeStoryAY(line.assessmentYear),
        amountMinor: line.amountMinor,
        component: bn ? line.paymentServiceBn : line.paymentServiceEn,
        taxType: taxTypeFromExplicitServiceLabel(line.paymentServiceEn, language),
      })),
    );
    const entries =
      lines.length && lines.reduce((sum, line) => sum + line.amountMinor, 0) === Math.round(row.amount * 100)
        ? lines
        : [{ id: row.id, year: row.years?.length === 1 ? row.year : '—', amountMinor: Math.round(row.amount * 100), component: row.title, taxType: undefined }];
    return entries.map((line) => ({
      id: line.id,
      occurredAt: row.occurredAt ?? row.date,
      code: 'PAYMENT_RECORD_PRESENT',
      title: row.title,
      assessmentYear: line.year,
      component: line.component,
      taxType: line.taxType,
      amountMinor: line.amountMinor,
      effectMinor: null,
      balanceAfterMinor: null,
      actor: tr('Not recorded', 'নথিভুক্ত নয়'),
      source: tr('Recorded payment', 'নথিভুক্ত পেমেন্ট'),
      paymentId: row.ref,
      reference: row.ref,
      status: resolvedStatus,
      reason: row.detail,
    }));
  });
}

export function resolveVisibleLedgerTotals(
  ledgerYear: string,
  fallbackTotals: { liability: number; applied: number; outstanding: number },
) {
  if (ledgerYear === 'all') {
    return STORY_TAX_YEARS.map((y) => storyYearSummary(y.year)!).reduce(
      (sum, item) => ({
        liability: sum.liability + item.liability,
        applied: sum.applied + item.applied,
        outstanding: sum.outstanding + item.outstanding,
      }),
      { liability: 0, applied: 0, outstanding: 0 },
    );
  }
  return storyYearSummary(ledgerYear) || fallbackTotals;
}

export function getUser1PageHeaderCopy(
  route: string,
  overviewRoute: boolean,
  tr: (en: string, bn: string) => string,
): { title: string; description: string | undefined } {
  const title =
    route === 'history'
      ? tr('Payments & activity', 'পেমেন্ট ও লেনদেন')
      : route === 'ledger'
        ? tr('Tax ledger', 'কর লেজার')
        : route === 'certificates'
          ? tr('Receipts & payment records', 'রসিদ ও পেমেন্ট রেকর্ড')
          : route === 'corrections'
            ? tr('Corrections & exceptions', 'সংশোধন ও ব্যতিক্রম')
            : route === 'journey'
              ? tr('My tax journey', 'আমার কর কার্যক্রম')
              : route === 'account_profile'
                ? tr('Taxpayer profile', 'করদাতা প্রোফাইল')
                : route === 'account_notifications'
                  ? tr('Notifications', 'বিজ্ঞপ্তি')
                  : route === 'account_settings'
                    ? tr('Profile settings', 'প্রোফাইল সেটিংস')
                    : tr('Overview', 'সংক্ষিপ্ত বিবরণ');
  const description = overviewRoute
    ? tr('Payments, recipients and follow-ups for your assessment year.', 'আপনার করবর্ষের পেমেন্ট, প্রাপক ও পরবর্তী করণীয়।')
    : route === 'history'
      ? tr('Review completed payments, received allocations and payment activity by assessment year.', 'করবর্ষ অনুযায়ী সম্পন্ন পেমেন্ট, প্রাপ্ত বরাদ্দ ও লেনদেনের কার্যক্রম দেখুন।')
      : route === 'ledger'
        ? tr('Track confirmed financial postings and recorded payment activity.', 'নিশ্চিত আর্থিক পোস্টিং ও নথিভুক্ত পেমেন্টের কার্যক্রম দেখুন।')
        : route === 'certificates'
          ? tr('View issued tax credit certificates and your recorded payment documents.', 'ইস্যুকৃত কর ক্রেডিট সনদপত্র ও সংরক্ষিত পেমেন্ট নথি দেখুন।')
          : route === 'corrections'
            ? tr('Submit and track correction requests and unresolved payment exceptions.', 'সংশোধনের আবেদন ও অমীমাংসিত পেমেন্ট ব্যতিক্রম দেখুন এবং অনুসরণ করুন।')
            : route === 'journey'
              ? tr('Follow your chronological payment activity across calendar years.', 'বছর অনুযায়ী আপনার পেমেন্টের ধারাবাহিক কার্যক্রম দেখুন।')
              : route === 'account_profile'
                ? tr('Review your taxpayer identity, registration details and tax circle.', 'আপনার করদাতা পরিচয়, নিবন্ধনের তথ্য ও কর সার্কেল দেখুন।')
                : route === 'account_notifications'
                  ? tr('Review authorization updates, correction notices and payment alerts.', 'অনুমোদনের হালনাগাদ, সংশোধনের বিজ্ঞপ্তি ও পেমেন্টের তথ্য দেখুন।')
                  : route === 'account_settings'
                    ? tr('Manage your language and workspace display preferences.', 'আপনার ভাষা ও ওয়ার্কস্পেস প্রদর্শনের পছন্দ পরিচালনা করুন।')
                    : undefined;
  return { title, description };
}

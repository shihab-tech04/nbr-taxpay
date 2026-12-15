import React from 'react';
import { ArrowRight, CalendarDays, Receipt, ShieldCheck, WalletCards } from 'lucide-react';
import { DashboardEmptyState } from '../DashboardSharedComposition';
import { UiButton } from '../../ui/Controls';
import type { ChallanReceipt, Language } from '../../../types/tax';

export type DashboardCategory = 'all' | 'income' | 'source' | 'travel';

const CARD_CLASS =
  'min-w-0 rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5 shadow-[0_1px_0_rgba(0,0,0,0.05)]';
const fmt = (v: number) => new Intl.NumberFormat('en-BD').format(v);

export const DASHBOARD_FILTER_LABELS: { key: DashboardCategory; en: string; bn: string }[] = [
  { key: 'all', en: 'All transactions', bn: 'সব লেনদেন' },
  { key: 'income', en: 'Income tax', bn: 'আয়কর' },
  { key: 'source', en: 'Source tax', bn: 'উৎসে কর' },
  { key: 'travel', en: 'Travel tax', bn: 'ভ্রমণ কর' },
];

export const classifyDashboardCategory = (kind: string): DashboardCategory => {
  const x = kind.toUpperCase();
  if (x.includes('TRAVEL')) return 'travel';
  if (x.includes('SOURCE') || x.includes('WITHHOLD')) return 'source';
  return 'income';
};

export const exportDashboardRecordsCsv = (records: ChallanReceipt[], language: Language): void => {
  const bn = language === 'bn';
  const esc = (x: string | number) => '"' + String(x).replace(/"/g, '""') + '"';
  const headings = bn
    ? ['রেফারেন্স', 'কর পরিশোধের ধরন', 'করবর্ষ', 'পরিমাণ ৳', 'ট্রেজারি অবস্থা']
    : ['Reference', 'Category', 'Assessment year', 'Amount ৳', 'Treasury status'];
  const body = [
    headings,
    ...records.map((r) => [
      r.challanNo,
      r.paymentCategory,
      r.assessmentYear,
      r.totalAmount,
      r.isSimulatedDemo &&
      (r.treasuryStatus === 'TREASURY_SCROLLED' || r.treasuryStatus === 'GATEWAY_SUCCESS')
        ? bn
          ? 'ট্রেজারি অবস্থা যাচাই করা হয়নি'
          : 'Treasury status not verified'
        : r.treasuryStatus,
    ]),
  ]
    .map((r) => r.map(esc).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Sohojkor_transactions.csv';
  a.click();
  URL.revokeObjectURL(url);
};

export interface DashboardDemoAnalyticsSectionProps {
  language: Language;
  exampleRecords: ChallanReceipt[];
  records: ChallanReceipt[];
  category: DashboardCategory;
  onSelectCategory: (category: DashboardCategory) => void;
  onNavigate: (route: string) => void;
  serviceShortcut: React.ReactNode;
}

export const DashboardDemoAnalyticsSection: React.FC<DashboardDemoAnalyticsSectionProps> = ({
  language,
  exampleRecords,
  records,
  category,
  onSelectCategory,
  onNavigate,
  serviceShortcut,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);
  const demoTotals = (['income', 'source', 'travel'] as DashboardCategory[]).map((k) =>
    exampleRecords
      .filter((r) => classifyDashboardCategory(String(r.paymentCategory)) === k)
      .reduce((n, r) => n + r.totalAmount, 0),
  );
  const sum = demoTotals.reduce((a, b) => a + b, 0);
  const amountOrDash = (value: number, hasRecords: boolean) =>
    hasRecords ? '৳ ' + fmt(value) : '—';

  const metrics = [
    {
      en: 'Recorded income tax',
      bn: 'নথিভুক্ত আয়কর',
      value: amountOrDash(demoTotals[0], exampleRecords.length > 0),
      note: 'Income-tax activity across recorded statuses',
      noteBn: 'নথিভুক্ত সকল অবস্থার আয়কর লেনদেন',
    },
    {
      en: 'Recorded source tax',
      bn: 'নথিভুক্ত উৎসে কর',
      value: amountOrDash(demoTotals[1], exampleRecords.length > 0),
      note: 'Withholding activity across recorded statuses',
      noteBn: 'নথিভুক্ত সকল অবস্থার উৎসে কর লেনদেন',
    },
    {
      en: 'Recorded travel tax',
      bn: 'নথিভুক্ত ভ্রমণ কর',
      value: amountOrDash(demoTotals[2], exampleRecords.length > 0),
      note: 'Travel-tax activity across recorded statuses',
      noteBn: 'নথিভুক্ত সকল অবস্থার ভ্রমণ কর লেনদেন',
    },
    {
      en: 'Payment records',
      bn: 'পেমেন্ট রেকর্ড',
      value: exampleRecords.length ? fmt(exampleRecords.length) : '—',
      note: 'Records in the selected year',
      noteBn: 'নির্বাচিত করবর্ষের রেকর্ড',
    },
  ];

  const empty = (heading: string, detail: string) => (
    <DashboardEmptyState icon="activity" title={heading} detail={detail} />
  );

  return (
    <>
      <section
        aria-label={tr('Payment records summary', 'পেমেন্ট রেকর্ডের সারসংক্ষেপ')}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {metrics.map((m, i) => (
          <article className={CARD_CLASS} key={m.en}>
            <div className="flex justify-between gap-2">
              <p className="text-sm text-taxpay-muted">{tr(m.en, m.bn)}</p>
              <span
                data-payment-service={
                  i === 1 ? 'SOURCE_TAX_DEPOSIT' : i === 2 ? 'TRAVEL_TAX' : 'TAX_WITH_RETURN'
                }
                className="taxpayer-dashboard__category-icon rounded-lg p-2"
              >
                {i === 1 ? (
                  <ShieldCheck size={19} aria-hidden="true" />
                ) : i === 2 ? (
                  <Receipt size={19} aria-hidden="true" />
                ) : (
                  <WalletCards size={19} aria-hidden="true" />
                )}
              </span>
            </div>
            <p className="mt-4 break-words text-xl font-semibold tabular-nums text-taxpay-text sm:text-2xl">
              {m.value}
            </p>
            <span className="sr-only">{tr(m.note, m.noteBn)}</span>
          </article>
        ))}
      </section>
      <div className="flex justify-end">
        <UiButton
          variant="quiet"
          className="!min-h-10 !px-2 text-sm font-semibold text-taxpay-dark underline underline-offset-2"
          type="button"
          onClick={() => onNavigate('ledger')}
        >
          {tr('Tax ledger', 'কর লেজার')}
          <ArrowRight size={14} aria-hidden="true" />
        </UiButton>
      </div>
      {serviceShortcut}
      <div className="grid gap-4 lg:grid-cols-[minmax(285px,1fr)_minmax(0,2.1fr)]">
        <section className={CARD_CLASS} aria-labelledby="composition-heading">
          <h2 id="composition-heading" className="text-base font-semibold text-taxpay-text">
            {tr('Payment composition', 'পেমেন্টের বিভাজন')}
          </h2>
          <p className="mt-1 text-sm text-taxpay-muted">
            {tr('Activity by payment category', 'খাতভিত্তিক লেনদেন')}
          </p>
          {exampleRecords.length ? (
            <>
              <div
                role="img"
                aria-label={tr('Transaction category breakdown', 'খাতভিত্তিক লেনদেন')}
                className="relative mx-auto my-6 h-52 w-52 rounded-full"
                style={{
                  background: `conic-gradient(var(--service-return-primary) 0% ${(100 * demoTotals[0]) / (sum || 1)}%, var(--service-withholding-primary) ${(100 * demoTotals[0]) / (sum || 1)}% ${(100 * (demoTotals[0] + demoTotals[1])) / (sum || 1)}%, var(--service-other-primary) ${(100 * (demoTotals[0] + demoTotals[1])) / (sum || 1)}% 100%)`,
                }}
              >
                <div className="absolute inset-[52px] flex items-center justify-center rounded-full bg-white px-2 text-center text-sm font-semibold text-taxpay-text">
                  {tr('Activity breakdown', 'লেনদেনের বিভাজন')}
                </div>
              </div>
              {[tr('Income tax', 'আয়কর'), tr('Source tax', 'উৎসে কর'), tr('Travel tax', 'ভ্রমণ কর')].map(
                (label, i) => (
                  <div
                    className="flex items-center justify-between border-t border-taxpay-border py-3 text-sm"
                    key={label}
                  >
                    <p>
                      <span
                        className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${
                          [
                            'taxpayer-category-legend__swatch--income',
                            'taxpayer-category-legend__swatch--source',
                            'taxpayer-category-legend__swatch--travel',
                          ][i]
                        }`}
                      />
                      {label}
                    </p>
                    <p className="font-semibold tabular-nums">৳ {fmt(demoTotals[i])}</p>
                  </div>
                ),
              )}
            </>
          ) : (
            empty(
              tr('No activity to summarize', 'সারসংক্ষেপের তথ্য নেই'),
              tr('No payment records for this assessment year.', 'এই করবর্ষে কোনো পেমেন্ট রেকর্ড নেই।'),
            )
          )}
        </section>
        <section className={CARD_CLASS} aria-labelledby="activity-heading">
          <div className="flex items-start justify-between">
            <div>
              <h2 id="activity-heading" className="text-base font-semibold text-taxpay-text">
                {tr('Transaction activity', 'লেনদেনের কার্যক্রম')}
              </h2>
              <p className="mt-1 text-sm text-taxpay-muted">
                {tr('Recorded payments by selected category', 'নির্বাচিত খাতে নথিভুক্ত পেমেন্ট')}
              </p>
            </div>
            <CalendarDays size={20} className="text-taxpay-primary" aria-hidden="true" />
          </div>
          <div
            className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4"
            role="group"
            aria-label={tr('Category filter', 'খাতের ফিল্টার')}
          >
            {DASHBOARD_FILTER_LABELS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={category === f.key}
                data-payment-service={
                  f.key === 'source'
                    ? 'SOURCE_TAX_DEPOSIT'
                    : f.key === 'travel'
                      ? 'TRAVEL_TAX'
                      : f.key === 'income'
                        ? 'TAX_WITH_RETURN'
                        : undefined
                }
                className={`taxpayer-dashboard__category-filter min-h-11 rounded-lg border px-2 text-sm font-semibold ${
                  category === f.key
                    ? 'border-taxpay-primary bg-taxpay-light text-taxpay-dark'
                    : 'border-taxpay-border bg-white text-taxpay-muted hover:bg-taxpay-surface-subtle'
                }`}
                onClick={() => onSelectCategory(f.key)}
              >
                {tr(f.en, f.bn)}
              </button>
            ))}
          </div>
          {records.length ? (
            <div
              className="mt-8 flex h-64 items-end gap-2 border-b border-taxpay-border pb-6"
              role="img"
              aria-label={tr('Transaction amounts by record', 'রেকর্ড অনুযায়ী লেনদেনের পরিমাণ')}
            >
              {records.slice(0, 12).map((r, i) => {
                const max = Math.max(...records.map((x) => x.totalAmount), 1);
                return (
                  <div
                    key={r.id}
                    className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2"
                  >
                    <p className="text-sm tabular-nums text-taxpay-muted">৳ {fmt(r.totalAmount)}</p>
                    <div
                      className="w-full max-w-12 rounded-t-md bg-taxpay-primary"
                      style={{ height: Math.max(8, (r.totalAmount / max) * 185) }}
                    />
                    <p className="text-sm tabular-nums text-taxpay-muted">{i + 1}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-5">
              {empty(
                tr('No activity for this selection', 'এই বাছাইয়ে লেনদেন নেই'),
                tr('No transactions match the selected category.', 'নির্বাচিত খাতে কোনো লেনদেন নেই।'),
              )}
            </div>
          )}
        </section>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={`${CARD_CLASS} flex flex-col justify-between`}>
          <div>
            <h2 className="text-base font-semibold text-taxpay-text">
              {tr('TDS & advance tax', 'টিডিএস ও অগ্রিম কর')}
            </h2>
            <p className="mt-3 text-sm font-normal text-taxpay-text">
              {tr('Recognized TDS / AIT', 'স্বীকৃত টিডিএস / এআইটি')}:{' '}
              <span className="font-normal text-taxpay-muted">
                {tr('Not available', 'পাওয়া যাচ্ছে না')}
              </span>
            </p>
            <p className="mt-2 text-sm text-taxpay-muted">
              {tr(
                'Posted withholding and advance tax credits appear after account verification.',
                'অ্যাকাউন্ট যাচাইয়ের পর উৎসে কর ও অগ্রিম করের ক্রেডিট এখানে দেখানো হয়।',
              )}
            </p>
          </div>
          <UiButton
            variant="quiet"
            className="mt-4 self-start !px-0 text-sm font-semibold text-taxpay-primary"
            type="button"
            onClick={() => onNavigate('ledger')}
          >
            {tr('Check tax ledger', 'কর লেজার দেখুন')}
            <ArrowRight size={16} aria-hidden="true" />
          </UiButton>
        </section>
        <section className={`${CARD_CLASS} flex flex-col justify-between`}>
          <div>
            <h2 className="text-base font-semibold text-taxpay-text">
              {tr('Challan & reconciliation', 'চালান ও সমন্বয়')}
            </h2>
            <p className="mt-3 text-sm font-normal text-taxpay-text">
              {tr('Government challan', 'সরকারি চালান')}:{' '}
              <span className="font-normal text-taxpay-muted">
                {tr('Not available', 'পাওয়া যাচ্ছে না')}
              </span>
            </p>
            <p className="mt-2 text-sm text-taxpay-muted">
              {tr(
                'Treasury scroll confirmation and receipts are stored under receipts & certificates.',
                'ট্রেজারি নিশ্চিতকরণ ও রসিদসমূহ রসিদ ও সনদপত্র বিভাগে সংরক্ষিত থাকে।',
              )}
            </p>
          </div>
          <UiButton
            variant="quiet"
            className="mt-4 self-start !px-0 text-sm font-semibold text-taxpay-primary"
            type="button"
            onClick={() => onNavigate('certificates')}
          >
            {tr('View documents', 'নথি দেখুন')}
            <ArrowRight size={16} aria-hidden="true" />
          </UiButton>
        </section>
        <section className={`${CARD_CLASS} flex flex-col justify-between`}>
          <div>
            <h2 className="text-base font-semibold text-taxpay-text">
              {tr('Payment lifecycle', 'পেমেন্টের জীবনচক্র')}
            </h2>
            {[
              ['Payment initiated', 'পেমেন্ট শুরু হয়েছে'],
              ['Gateway processing', 'গেটওয়ে প্রক্রিয়াকরণ'],
              ['Treasury confirmed', 'ট্রেজারি নিশ্চিতকরণ'],
              ['Ledger reconciled', 'লেজার সমন্বয়'],
            ].map(([enStep, bnStep], i) => (
              <div key={enStep} className="flex items-start gap-3 border-b border-taxpay-border py-3 last:border-b-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-taxpay-light text-sm font-semibold tabular-nums text-taxpay-primary">
                  {String(i + 1).padStart(2, '0')}
                </div>
                <div>
                  <p className="text-sm font-semibold text-taxpay-text">{tr(enStep, bnStep)}</p>
                  <p className="text-sm text-taxpay-muted">
                    {tr('Status not established', 'অবস্থা নিশ্চিত নয়')}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <UiButton
            variant="quiet"
            className="mt-3 self-start !px-0 text-sm font-semibold text-taxpay-primary"
            type="button"
            onClick={() => onNavigate('journey')}
          >
            {tr('Full payment journey', 'সম্পূর্ণ পেমেন্ট যাত্রা')}
            <ArrowRight size={16} aria-hidden="true" />
          </UiButton>
        </section>
      </div>
    </>
  );
};

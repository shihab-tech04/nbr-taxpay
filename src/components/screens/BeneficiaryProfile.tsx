import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CreditCard, RefreshCw } from 'lucide-react';
import type { SimulationUser } from '../../contracts/paymentSimulationContract';
import type { Beneficiary } from '../../services/beneficiaries';
import { beneficiaryNameForDisplay } from '../../services/beneficiaryNames';
import { beneficiaryFinalTagLabel } from '../../services/beneficiaryTags';
import {
  loadBeneficiaryProfilePayments,
  countsTowardBeneficiaryPaidTotal,
  type BeneficiaryProfilePayment,
} from '../../services/beneficiaryProfileHistory';
import { formatCurrency, formatNumber } from '../../services/numberFormat';
import { paymentDateInRange } from '../../services/paymentDateFilter';
import { UiButton, UiInput, UiSelect } from '../ui/Controls';
import { TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import {
  TaxPayActiveFilterChips,
  TaxPayAssessmentYearFilter,
  TaxPayOfficeRegisterFilters,
  TaxPayOfficeRegisterFooter,
  TaxPayOfficeRegisterToolbar,
} from '../ui/TaxPayDataTable';
import { PaymentTimeline, type PaymentTimelineGroup, type PaymentTimelineTone } from '../ui/PaymentTimeline';
import { TaxPayModal } from '../ui/TaxPayModal';
import { ReceiptView } from '../common/ReceiptView';
import { useTaxState } from '../../services/taxState';
import { reuseRecordedPayment } from '../../services/paymentReuse';
import { activePreviewSession } from '../../services/previewAccountSession';
import { formatUiDateOnly } from '../../utils/timeFormat';
import { countActiveTableFilters, downloadTableCsv } from '../../utils/unifiedTableHelpers';

type Props = {
  person: Beneficiary;
  ownerUid: string | null;
  previewId: SimulationUser | null;
  language: 'en' | 'bn';
  onBack: () => void;
  onMakePayment: () => void;
  backToActivity?: boolean;
};

const paymentStatus = (status: BeneficiaryProfilePayment['status'], bn: boolean) =>
  status === 'SIMULATED_SUCCESS' || status === 'SIMULATED'
    ? bn ? 'নথিভুক্ত' : 'Recorded'
    : status === 'PENDING'
      ? bn ? 'অপেক্ষমাণ' : 'Pending'
      : status === 'FAILED'
        ? bn ? 'ব্যর্থ' : 'Failed'
        : bn ? 'বাতিল / ফেরত' : 'Reversed';

const paymentStatusTone = (status: BeneficiaryProfilePayment['status']): PaymentTimelineTone =>
  status === 'SIMULATED_SUCCESS' || status === 'SIMULATED'
    ? 'positive'
    : status === 'PENDING'
      ? 'pending'
      : 'attention';

export const BeneficiaryProfile: React.FC<Props> = ({
  person,
  ownerUid,
  previewId,
  language,
  onBack,
  onMakePayment,
  backToActivity = false,
}) => {
  const { navigate, startPaymentReuse } = useTaxState();
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

  const [snapshot, setSnapshot] = useState<{
    identity: string;
    state: 'loading' | 'ready' | 'error';
    rows: BeneficiaryProfilePayment[];
  }>({
    identity: '',
    state: 'loading',
    rows: [],
  });
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [year, setYear] = useState('all');
  const [head, setHead] = useState('all');
  const [status, setStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selection, setSelection] = useState<{ identity: string; payment: BeneficiaryProfilePayment } | null>(null);

  const identity = (ownerUid ?? previewId ?? '') + ':' + person.id + ':' + person.tin;
  const selected = selection?.identity === identity ? selection.payment : null;
  const verifiedOwner = ownerUid ?? (previewId && activePreviewSession()?.profileId === previewId ? previewId : null);

  useEffect(() => {
    let active = true;
    setSnapshot({ identity, state: 'loading', rows: [] });
    setSelection(null);
    void loadBeneficiaryProfilePayments(person.tin, ownerUid, previewId, language)
      .then((rows) => {
        if (active) setSnapshot({ identity, state: 'ready', rows });
      })
      .catch(() => {
        if (active) setSnapshot({ identity, state: 'error', rows: [] });
      });
    const onRefresh = () => {
      if (active) setRevision((value) => value + 1);
    };
    window.addEventListener('taxpay:story-payments-recovered', onRefresh);
    window.addEventListener('taxpay:received-notices-changed', onRefresh);
    window.addEventListener('taxpay:preview-corrections-changed', onRefresh);
    window.addEventListener('taxpay:correction-notices-changed', onRefresh);
    return () => {
      active = false;
      window.removeEventListener('taxpay:story-payments-recovered', onRefresh);
      window.removeEventListener('taxpay:received-notices-changed', onRefresh);
      window.removeEventListener('taxpay:preview-corrections-changed', onRefresh);
      window.removeEventListener('taxpay:correction-notices-changed', onRefresh);
    };
  }, [identity, ownerUid, previewId, language, revision]);

  const state = snapshot.identity === identity ? snapshot : { identity, state: 'loading' as const, rows: [] };

  const selectedReuse = useMemo(() => {
    if (!selected?.receipt || !verifiedOwner) return null;
    const linked = selected.batchId ? state.rows.filter((row) => row.batchId === selected.batchId) : [selected];
    const originals = [...new Map(linked.filter((row) => row.receipt).map((row) => [row.paymentId, row.receipt!])).values()];
    try {
      return reuseRecordedPayment(originals, verifiedOwner, null, selected.batchId ?? selected.paymentId);
    } catch {
      return null;
    }
  }, [selected, verifiedOwner, state.rows]);

  const paidRows = useMemo(() => state.rows.filter(countsTowardBeneficiaryPaidTotal), [state.rows]);
  const years = useMemo(() => Array.from(new Set(state.rows.map((row) => row.assessmentYear))).sort().reverse(), [state.rows]);
  const heads = useMemo(() => Array.from(new Set(state.rows.map((row) => row.paymentHead))).sort(), [state.rows]);
  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const filtered = useMemo(
    () =>
      state.rows.filter(
        (row) =>
          !invalidDateRange &&
          paymentDateInRange(row.createdAt, dateFrom, dateTo) &&
          (year === 'all' || row.assessmentYear === year) &&
          (head === 'all' || row.paymentHead === head) &&
          (status === 'all' || (status === 'recorded' ? countsTowardBeneficiaryPaidTotal(row) : row.status === status)) &&
          (!search.trim() ||
            [row.reference, row.paymentId, row.transactionId, row.assessmentYear, row.paymentHead].some((value) =>
              value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
            )),
      ),
    [state.rows, search, year, head, status, dateFrom, dateTo, invalidDateRange],
  );

  const totalMinor = paidRows.reduce((total, row) => total + BigInt(row.amountMinor), 0n);
  const totalMoney =
    totalMinor <= BigInt(Number.MAX_SAFE_INTEGER)
      ? formatCurrency(Number(totalMinor) / 100, language)
      : tr('Amount unavailable', 'পরিমাণ পাওয়া যায়নি');
  const uniqueTransactions = new Set(paidRows.map((row) => row.transactionId)).size;
  const paidYears = new Set(paidRows.map((row) => row.assessmentYear)).size;
  const paidHeads = new Set(paidRows.map((row) => row.paymentHead)).size;

  const name = beneficiaryNameForDisplay(person.display_name, tr('Name not provided', 'নাম দেওয়া হয়নি'));
  const tag = beneficiaryFinalTagLabel(person.tag, person.relationship, language, person.other_label);
  const date = (value: string) => (Number.isFinite(Date.parse(value)) ? formatUiDateOnly(value, language, { day: '2-digit' }) : '—');
  const calendarYear = (value: string) =>
    Number.isFinite(Date.parse(value)) ? String(new Date(value).getUTCFullYear()) : tr('Date unknown', 'তারিখ অজানা');

  const timelineGroups = useMemo<PaymentTimelineGroup[]>(() => {
    const groupKeys = [...new Set(filtered.map((row) => calendarYear(row.createdAt)))];
    return groupKeys.map((yearKey) => {
      const entries = filtered.filter((row) => calendarYear(row.createdAt) === yearKey);
      const yearTotal = entries
        .filter(countsTowardBeneficiaryPaidTotal)
        .reduce((sum, row) => sum + BigInt(row.amountMinor), 0n);
      const yearTotalDisplay =
        yearTotal <= BigInt(Number.MAX_SAFE_INTEGER)
          ? formatCurrency(Number(yearTotal) / 100, language)
          : tr('Amount unavailable', 'পরিমাণ পাওয়া যায়নি');

      return {
        key: yearKey,
        title: yearKey,
        summary: `${tr('Recorded', 'নথিভুক্ত')}: ${yearTotalDisplay}`,
        entries: entries.map((row) => ({
          key: row.key,
          title: row.paymentHead,
          assessmentYear: row.assessmentYear ? `${tr('AY', 'করবর্ষ')} ${row.assessmentYear}` : undefined,
          dateLabel: date(row.createdAt),
          dateTime: row.createdAt,
          reference: row.reference,
          amount: formatCurrency(row.amountMinor / 100, language),
          statusLabel: paymentStatus(row.status, bn),
          statusTone: paymentStatusTone(row.status),
          onClick: () => setSelection({ identity, payment: row }),
          ariaLabel: `${row.paymentHead} · ${row.assessmentYear} · ${formatCurrency(row.amountMinor / 100, language)}`,
        })),
      };
    });
  }, [filtered, identity, language, bn]);

  const clearAllFilters = () => {
    setSearch('');
    setYear('all');
    setHead('all');
    setStatus('all');
    setDateFrom('');
    setDateTo('');
  };

  const activeFilterChips = [
    ...(search.trim() ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + search.trim(), onRemove: () => setSearch('') }] : []),
    ...(year !== 'all' ? [{ key: 'year', label: tr('Assessment year: ', 'করবর্ষ: ') + year, onRemove: () => setYear('all') }] : []),
    ...(head !== 'all' ? [{ key: 'head', label: tr('Tax head: ', 'করের খাত: ') + head, onRemove: () => setHead('all') }] : []),
    ...(status !== 'all'
      ? [
          {
            key: 'status',
            label:
              tr('Status: ', 'অবস্থা: ') +
              (status === 'recorded' ? tr('Recorded', 'নথিভুক্ত') : paymentStatus(status as BeneficiaryProfilePayment['status'], bn)),
            onRemove: () => setStatus('all'),
          },
        ]
      : []),
    ...(dateFrom ? [{ key: 'from', label: tr('From: ', 'শুরু: ') + dateFrom, onRemove: () => setDateFrom('') }] : []),
    ...(dateTo ? [{ key: 'to', label: tr('To: ', 'শেষ: ') + dateTo, onRemove: () => setDateTo('') }] : []),
  ];

  return (
    <TaxpayerPageShell
      as="section"
      lang={language}
      aria-labelledby="beneficiary-profile-title"
      data-testid="beneficiary-profile"
    >
      <div className="space-y-5">
        <div>
          <UiButton type="button" variant="quiet" className="-ms-2 gap-2 px-2.5" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden="true" />
            {backToActivity
              ? tr('Back to activity', 'লেনদেনের তালিকায় ফিরুন')
              : tr('Back to beneficiaries', 'উপকারভোগীর তালিকায় ফিরুন')}
          </UiButton>
        </div>

        <TaxpayerPageHeading
          id="beneficiary-profile-title"
          title={name}
          actions={
            <UiButton type="button" variant="primary" className="gap-2" onClick={onMakePayment}>
              <CreditCard size={17} aria-hidden="true" />
              {tr('Make payment', 'পেমেন্ট করুন')}
            </UiButton>
          }
        />

        <div className="flex flex-wrap items-center gap-2.5 text-[14px] text-[#526071]">
          {tag && (
            <span className="inline-flex items-center rounded-lg border border-[#dce4ef] bg-white px-2.5 py-1 font-semibold text-[#1e293b]">
              {tag}
            </span>
          )}
          <span className="inline-flex items-center rounded-lg border border-[#dce4ef] bg-white px-2.5 py-1 font-mono-plex text-[#334155]">
            e-TIN: {person.tin}
          </span>
        </div>

        {state.state === 'loading' && (
          <p role="status" className="rounded-2xl border border-[#e5eaf0] bg-white p-6 text-sm text-[#5f6b7a]">
            {tr('Loading beneficiary payment history…', 'উপকারভোগীর পেমেন্ট ইতিহাস লোড হচ্ছে…')}
          </p>
        )}

        {state.state === 'error' && (
          <div role="alert" className="rounded-2xl border border-[#e5eaf0] bg-white p-6">
            <p className="text-sm text-taxpay-error">
              {tr(
                'This beneficiary’s payment history could not be verified.',
                'এই উপকারভোগীর পেমেন্ট ইতিহাস যাচাই করা যায়নি।',
              )}
            </p>
            <UiButton type="button" variant="outline" className="mt-3 gap-2" onClick={() => setRevision((value) => value + 1)}>
              <RefreshCw size={16} aria-hidden="true" />
              {tr('Try again', 'আবার চেষ্টা করুন')}
            </UiButton>
          </div>
        )}

        {state.state === 'ready' && (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label={tr('Payment overview', 'পেমেন্টের সারসংক্ষেপ')}>
              {[
                { label: tr('Total recorded', 'মোট নথিভুক্ত'), value: totalMoney },
                { label: tr('Transactions', 'লেনদেন'), value: formatNumber(uniqueTransactions, language) },
                { label: tr('Assessment years', 'করবর্ষ'), value: formatNumber(paidYears, language) },
                { label: tr('Tax heads', 'করের খাত'), value: formatNumber(paidHeads, language) },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-[#e5eaf0] bg-white px-5 py-4 transition-shadow duration-200 ease-in-out hover:shadow-[0_2px_8px_rgba(15,23,42,0.05)]"
                >
                  <p className="text-[14px] font-normal text-[#5f6b7a]">{item.label}</p>
                  <p className="mt-2 break-words text-[22px] font-bold leading-tight tabular-nums text-[#0f172a]">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            <section
              aria-label={tr('Beneficiary payment timeline', 'উপকারভোগীর পেমেন্ট সময়রেখা')}
              className="taxpay-office-register-frame overflow-hidden rounded-2xl border border-[#e5eaf0] bg-white"
            >
              <TaxPayOfficeRegisterToolbar
                language={language}
                title={tr('Payment timeline', 'পেমেন্টের সময়রেখা')}
                count={filtered.length}
                total={state.rows.length}
                countLabel={tr('entries', 'রেকর্ড')}
                searchValue={search}
                searchLabel={tr('Search', 'অনুসন্ধান')}
                searchPlaceholder={tr('Head or reference', 'খাত বা রেফারেন্স')}
                onSearchChange={setSearch}
                filtersOpen={filtersOpen}
                onToggleFilters={() => setFiltersOpen((value) => !value)}
                filterLabel={tr('Filter', 'ফিল্টার')}
                activeFilterCount={countActiveTableFilters([year, head, status, dateFrom, dateTo])}
                onDownload={() =>
                  downloadTableCsv(
                    'Sohojkor_beneficiary_timeline.csv',
                    [
                      tr('Reference', 'রেফারেন্স'),
                      tr('Tax head', 'করের খাত'),
                      tr('Assessment year', 'করবর্ষ'),
                      tr('Date', 'তারিখ'),
                      tr('Status', 'অবস্থা'),
                      tr('Amount (৳)', 'পরিমাণ (৳)'),
                    ],
                    filtered.map((row) => [
                      row.reference,
                      row.paymentHead,
                      row.assessmentYear,
                      date(row.createdAt),
                      paymentStatus(row.status, bn),
                      formatCurrency(row.amountMinor / 100, language),
                    ]),
                  )
                }
                downloadLabel={tr('Download beneficiary timeline CSV', 'উপকারভোগীর সময়রেখা CSV ডাউনলোড')}
                downloadDisabled={filtered.length === 0}
              />

              <TaxPayOfficeRegisterFilters open={filtersOpen} className="taxpay-record-page-filters">
                <TaxPayAssessmentYearFilter language={language} value={year} options={years} onChange={setYear} />
                <label className="taxpayer-transaction-filter">
                  <span>{tr('Tax head', 'করের খাত')}</span>
                  <UiSelect value={head} onChange={(e) => setHead(e.target.value)}>
                    <option value="all">{tr('All tax heads', 'সব করের খাত')}</option>
                    {heads.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </UiSelect>
                </label>
                <label className="taxpayer-transaction-filter">
                  <span>{tr('Status', 'অবস্থা')}</span>
                  <UiSelect value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="all">{tr('All statuses', 'সব অবস্থা')}</option>
                    <option value="recorded">{tr('Recorded', 'নথিভুক্ত')}</option>
                    <option value="PENDING">{tr('Pending', 'অপেক্ষমাণ')}</option>
                    <option value="FAILED">{tr('Failed', 'ব্যর্থ')}</option>
                    <option value="REVERSED">{tr('Reversed', 'বাতিল / ফেরত')}</option>
                  </UiSelect>
                </label>
                <label className="taxpayer-transaction-filter">
                  <span>{tr('From date', 'শুরুর তারিখ')}</span>
                  <UiInput
                    type="date"
                    value={dateFrom}
                    max={dateTo || undefined}
                    aria-label={tr('Filter history from date', 'শুরুর তারিখ থেকে ইতিহাস ফিল্টার করুন')}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </label>
                <label className="taxpayer-transaction-filter">
                  <span>{tr('To date', 'শেষ তারিখ')}</span>
                  <UiInput
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    aria-label={tr('Filter history to date', 'শেষ তারিখ পর্যন্ত ইতিহাস ফিল্টার করুন')}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </label>
              </TaxPayOfficeRegisterFilters>

              <TaxPayActiveFilterChips
                language={language}
                clearLabel={tr('Clear filters', 'ফিল্টার মুছুন')}
                onClear={clearAllFilters}
                filters={activeFilterChips}
              />

              <div className="bg-[#f8fafc]/50 p-5 sm:p-6">
                {invalidDateRange && (
                  <p className="mb-4 text-sm text-taxpay-error" role="alert">
                    {tr('From date must be on or before the to date.', 'শুরুর তারিখ শেষ তারিখের পরে হতে পারবে না।')}
                  </p>
                )}

                {state.rows.length === 0 && (
                  <p
                    data-testid="beneficiary-profile-empty"
                    className="rounded-xl border border-dashed border-[#d7dfe9] bg-white p-6 text-center text-sm text-[#5f6b7a]"
                  >
                    {tr('No payment history yet for this beneficiary.', 'এই উপকারভোগীর জন্য এখনো কোনো পেমেন্টের ইতিহাস নেই।')}
                  </p>
                )}

                {state.rows.length > 0 && filtered.length === 0 && (
                  <div className="rounded-xl border border-[#e5eaf0] bg-white p-6 text-center text-sm text-[#5f6b7a]">
                    <p>{tr('No payments match these filters.', 'এই ফিল্টারে কোনো পেমেন্ট নেই।')}</p>
                    {activeFilterChips.length === 0 && (
                      <UiButton type="button" variant="quiet" className="mt-2" onClick={clearAllFilters}>
                        {tr('Clear filters', 'ফিল্টার মুছুন')}
                      </UiButton>
                    )}
                  </div>
                )}

                {timelineGroups.length > 0 && (
                  <PaymentTimeline
                    groups={timelineGroups}
                    listTestId="beneficiary-chronological-timeline"
                    ariaLabel={tr('Beneficiary payment timeline', 'উপকারভোগীর পেমেন্ট সময়রেখা')}
                  />
                )}
              </div>

              <TaxPayOfficeRegisterFooter
                shown={filtered.length}
                total={state.rows.length}
                labels={{
                  showing: tr('Showing', 'দেখানো হচ্ছে'),
                  of: tr('of', 'মোট'),
                  records: tr('entries', 'রেকর্ড'),
                }}
              />
            </section>
          </>
        )}
      </div>

      {selected && (
        <TaxPayModal
          title={selected.receipt ? tr('Payment certificate', 'পেমেন্ট সনদ') : tr('Payment details', 'পেমেন্টের বিবরণ')}
          service="status"
          className="receipt-modal"
          onClose={() => setSelection(null)}
          footer={<></>}
        >
          {selected.receipt ? (
            <ReceiptView
              receipt={selected.receipt}
              embedded
              transactionActions={Boolean(verifiedOwner)}
              onPayAgain={
                selectedReuse
                  ? () => {
                      setSelection(null);
                      startPaymentReuse(selectedReuse);
                    }
                  : undefined
              }
              onApplyForCorrection={
                verifiedOwner
                  ? () => {
                      const reference = selected.receipt!.challanNo;
                      setSelection(null);
                      navigate('corrections', {
                        originalReference: reference,
                        applyForCorrection: Boolean(previewId),
                      });
                    }
                  : undefined
              }
            />
          ) : (
            <dl className="grid grid-cols-1 gap-4 rounded-xl border border-[#e5eaf0] bg-white p-5 text-[14px] sm:grid-cols-2">
              <div>
                <dt className="text-[#64748b]">{tr('Payment head', 'পেমেন্ট খাত')}</dt>
                <dd className="mt-1 font-semibold text-[#0f172a]">{selected.paymentHead}</dd>
              </div>
              <div>
                <dt className="text-[#64748b]">{tr('Assessment year', 'করবর্ষ')}</dt>
                <dd className="mt-1 font-semibold text-[#0f172a]">{selected.assessmentYear}</dd>
              </div>
              <div>
                <dt className="text-[#64748b]">{tr('Status', 'অবস্থা')}</dt>
                <dd className="mt-1 font-semibold text-[#0f172a]">{paymentStatus(selected.status, bn)}</dd>
              </div>
              <div>
                <dt className="text-[#64748b]">{tr('Amount', 'পরিমাণ')}</dt>
                <dd className="mt-1 font-bold tabular-nums text-[#0f172a]">
                  {formatCurrency(selected.amountMinor / 100, language)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[#64748b]">{tr('Reference', 'রেফারেন্স')}</dt>
                <dd className="mt-1 break-all font-mono-plex text-[#0f172a]">{selected.reference}</dd>
              </div>
            </dl>
          )}
        </TaxPayModal>
      )}
    </TaxpayerPageShell>
  );
};

import {TaxPayTransactionGrid,TransactionSummaryCell,TransactionPartyCell} from '../ui/TaxPayTransactionGrid';
import {TaxPayAssessmentYearFilter} from '../ui/TaxPayDataTable';
import {tableStatusBadgeClass} from '../../services/tableStatusGroup';
import {TaxPayModal} from '../ui/TaxPayModal';
import React from 'react';
import { ServiceCategoryTag } from '../ui/ServiceCategoryTag';
import { UiButton, UiSelect } from '../ui/Controls';
import { collectAssessmentYearOptions, countActiveTableFilters, downloadTableCsv, normalizeAssessmentYearValue } from '../../utils/unifiedTableHelpers';
import { useTaxState } from '../../services/taxState';
import { buildDemoNextActions, nextActionDescription, nextActionDestination } from '../../services/demoNextActions';
import type { DemoUserId } from '../../data/demoUsers';
import type { Language } from '../../types/tax';
import {
  useDemoSqlProfileAndServiceRecords,
  type DemoServiceCode,
  type DemoServiceRecordState,
  type DemoSqlServiceRecord,
} from '../../services/demoSqlProfiles';

type Bilingual = { en: string; bn: string };
const serviceLabels: Record<DemoServiceCode, Bilingual> = {
  TAX_WITH_RETURN: { en: 'Tax with return', bn: 'রিটার্নের সঙ্গে কর' },
  ADVANCE_TAX: { en: 'Advance income tax', bn: 'অগ্রিম আয়কর' },
  ASSESSED_DEMAND: { en: 'Assessed tax demand', bn: 'নির্ধারিত কর দাবি' },
  PENALTY: { en: 'Penalty payment', bn: 'জরিমানা পরিশোধ' },
  SOURCE_TAX_DEPOSIT: { en: 'Source tax deposit (TDS/TCS)', bn: 'উৎসে কর জমা (টিডিএস/টিসিএস)' },
  APPELLATE_TRIBUNAL: { en: 'Appellate Tribunal payment', bn: 'আপিল ট্রাইব্যুনাল পেমেন্ট' },
  OTHER_TAX_PAYMENT: { en: 'Other tax payments', bn: 'অন্যান্য কর পরিশোধ' },
  TRAVEL_TAX: { en: 'Travel tax', bn: 'ভ্রমণ কর' },
};
const stateLabels: Record<DemoServiceRecordState, Bilingual> = {
  SIMULATED: { en: 'Recorded', bn: 'নথিভুক্ত' },
  PENDING: { en: 'Pending', bn: 'অপেক্ষমাণ' },
  FAILED: { en: 'Failed', bn: 'ব্যর্থ' },
  REVERSED: { en: 'Reversed', bn: 'প্রত্যাবর্তিত' },
  REVIEW_REQUIRED: { en: 'Review required', bn: 'পর্যালোচনা প্রয়োজন' },
};
const reviewStates: ReadonlySet<DemoServiceRecordState> = new Set([
  'PENDING', 'FAILED', 'REVERSED', 'REVIEW_REQUIRED',
]);

const amount = (minor: number | bigint, locale: string): string => {
  // Format whole taka and paisa separately so no floating-point rounding is introduced.
  const minorAsInteger = BigInt(minor);
  const fullTaka = minorAsInteger / 100n;
  const paisa = Number(minorAsInteger % 100n);
  const whole = new Intl.NumberFormat(locale).format(fullTaka);
  const fractional = new Intl.NumberFormat(locale, {
    minimumIntegerDigits: 2, useGrouping: false,
  }).format(paisa);
  return `৳ ${whole}.${fractional}`;
};

const simulationSummary = (records: readonly DemoSqlServiceRecord[]) => {
  const simulated = records.filter(record => record.state === 'SIMULATED');
  return {
    distinctServices: new Set(records.map(record => record.serviceCode)).size,
    incomeSimulated: simulated.filter(record => record.serviceCode !== 'TRAVEL_TAX'),
    travelSimulated: simulated.filter(record => record.serviceCode === 'TRAVEL_TAX'),
    attention: records.filter(record => reviewStates.has(record.state)),
  };
};

export interface DemoServiceRecordsPanelProps {
  userId: DemoUserId;
  language: Language;
}

/** SQL-backed records for the selected public fictional user; no local data fallback. */
export const DemoServiceRecordsPanel: React.FC<DemoServiceRecordsPanelProps> = ({ userId, language }) => {
  const { status, profile, records, error } = useDemoSqlProfileAndServiceRecords(userId);
  const bn = language === 'bn';
  const locale = bn ? 'bn-BD' : 'en-BD';
  const tr = (en: string, bangla: string) => bn ? bangla : en;
  const label = (value: Bilingual) => value[language];
  const summary = simulationSummary(records);
  const { navigate } = useTaxState();
  const nextActions = buildDemoNextActions(records);
  const [selectedRecordId, setSelectedRecordId] = React.useState<string | null>(null);
  const [recordSearch, setRecordSearch] = React.useState('');
  const [recordYear, setRecordYear] = React.useState('all');
  const [recordStatus, setRecordStatus] = React.useState<DemoServiceRecordState | 'all'>('all');
  const [recordOrder, setRecordOrder] = React.useState<'newest' | 'oldest'>('newest');
  React.useEffect(() => {
    setSelectedRecordId(null);
    setRecordSearch('');
    setRecordYear('all');
    setRecordStatus('all');
    setRecordOrder('newest');
  }, [userId]);
  const availableRecordYears = React.useMemo(
    () => collectAssessmentYearOptions(records.map(record => record.assessmentYear)),
    [records],
  );
  const filteredRecords = React.useMemo(() => records
    .filter(record => {
      if(recordYear !== 'all' && normalizeAssessmentYearValue(record.assessmentYear) !== normalizeAssessmentYearValue(recordYear))return false;
      if(recordStatus !== 'all' && record.state !== recordStatus)return false;
      const term = recordSearch.trim().toLocaleLowerCase();
      return !term || [
        record.recordId,record.assessmentYear??'',record.relatedUserId??'',
        record.participantRole,serviceLabels[record.serviceCode].en,serviceLabels[record.serviceCode].bn,
      ].join(' ').toLocaleLowerCase().includes(term);
    })
    .slice()
    .sort((a,b) => (recordOrder === 'newest' ? -1 : 1) *
      (a.recordedAt.localeCompare(b.recordedAt) || a.recordId.localeCompare(b.recordId))),
    [records,recordSearch,recordYear,recordStatus,recordOrder]);
  const selectedRecord = records.find(record =>
    record.userId === userId && record.recordId === selectedRecordId) ?? null;
  const sumMinor = (rows: readonly DemoSqlServiceRecord[]) =>
    rows.reduce((total, record) => total + BigInt(record.amountMinor), 0n);
  const renderDate = (value: string) => new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  }).format(new Date(value));
  const summaryCards = [
    {
      key: 'records',
      title: tr('Service records', 'সেবার রেকর্ড'),
      value: new Intl.NumberFormat(locale).format(records.length),
      detail: tr(`${summary.distinctServices} of 8 service types`, `৮টি সেবার মধ্যে ${new Intl.NumberFormat(locale).format(summary.distinctServices)}টি`),
    },
    {
      key: 'income',
      title: tr('Income-tax records', 'আয়কর রেকর্ড'),
      value: summary.incomeSimulated.length ? amount(sumMinor(summary.incomeSimulated), locale) : '—',
      detail: tr('Seven income-tax service types', 'সাত ধরনের আয়কর সেবা'),
    },
    {
      key: 'travel',
      title: tr('Travel-tax records', 'ভ্রমণ কর রেকর্ড'),
      value: summary.travelSimulated.length ? amount(sumMinor(summary.travelSimulated), locale) : '—',
      detail: tr('Separate from income-tax amounts', 'আয়করের হিসাব থেকে পৃথক'),
    },
    {
      key: 'attention',
      title: tr('Other statuses', 'অন্যান্য অবস্থা'),
      value: new Intl.NumberFormat(locale).format(summary.attention.length),
      detail: tr('Pending, review, failed or reversed', 'অপেক্ষমাণ, পর্যালোচনা, ব্যর্থ বা প্রত্যাবর্তিত'),
    },
  ];
  const renderState = (record: DemoSqlServiceRecord) => (
    <span className={tableStatusBadgeClass(record.state)}>
      {label(stateLabels[record.state])}
    </span>
  );
  const participant = (record: DemoSqlServiceRecord) => record.participantRole === 'PAYER'
    ? tr('Payer', 'পরিশোধকারী') : tr('Beneficiary', 'সুবিধাভোগী');

  return (
    <section
      aria-labelledby={`taxpay-sql-services-title-${userId}`}
      aria-busy={status === 'loading'}
      className="space-y-4 rounded-2xl border border-taxpay-border bg-white p-4 shadow-sm sm:p-5"
      data-testid="demo-sql-service-panel"
      data-scenario-user={userId}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`taxpay-sql-services-title-${userId}`} className="text-lg font-semibold text-taxpay-text sm:text-xl">
            {tr('Tax service activity', 'কর সেবার কার্যক্রম')}
          </h2>
          {status === 'ready' && profile && (
            <>
              {(bn ? profile.nameBn : profile.nameEn) && <p className="mt-1 text-sm font-semibold text-taxpay-dark">{bn ? profile.nameBn : profile.nameEn}</p>}
              {(bn ? profile.focusBn : profile.focusEn) && <p className="mt-1 text-sm text-taxpay-muted">{bn ? profile.focusBn : profile.focusEn}</p>}
              {(profile.tinStub || profile.jurisdictionLabel) && (
                <p className="mt-1 text-sm text-taxpay-muted">
                  {[profile.tinStub, profile.jurisdictionLabel].filter(Boolean).join(' · ')}
                </p>
              )}
            </>
          )}
        </div>
        <span className="rounded-full border border-taxpay-border bg-taxpay-light px-3 py-1 text-sm font-semibold text-taxpay-primary">
          {userId}
        </span>
      </header>

      {status === 'loading' && (
        <p className="rounded-xl bg-taxpay-surface-subtle px-4 py-6 text-sm text-taxpay-muted" role="status">
          {tr('Loading stored service records…', 'সংরক্ষিত সেবার রেকর্ড লোড হচ্ছে…')}
        </p>
      )}
      {status === 'error' && (
        <div className="rounded-xl border border-taxpay-error/30 bg-taxpay-error/10 px-4 py-5" role="alert">
          <h3 className="text-sm font-semibold text-taxpay-error">{tr('Service records unavailable', 'সেবার রেকর্ড পাওয়া যাচ্ছে না')}</h3>
          <p className="mt-1 text-sm text-taxpay-error">{error}</p>
        </div>
      )}
      {status === 'ready' && !profile && (
        <p className="rounded-xl border border-taxpay-border bg-taxpay-surface-subtle px-4 py-5 text-sm text-taxpay-muted" role="status">
          {tr('No profile found for this account.', 'এই অ্যাকাউন্টের প্রোফাইল পাওয়া যায়নি।')}
        </p>
      )}
      {status === 'ready' && profile && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4" aria-label={tr('Service activity summary', 'সেবা কার্যক্রমের সারসংক্ষেপ')}>
            {summaryCards.map(card => (
              <article className="min-w-0 rounded-xl border border-taxpay-border bg-taxpay-surface-subtle p-3 sm:p-4" key={card.key}>
                <h3 className="text-sm font-semibold text-taxpay-muted">{card.title}</h3>
                <p className="mt-2 break-words text-lg font-semibold tabular-nums text-taxpay-text sm:text-xl">{card.value}</p>
                <p className="mt-1 text-sm leading-5 text-taxpay-muted">{card.detail}</p>
              </article>
            ))}
          </div>
          <section aria-labelledby={`taxpayer-next-actions-${userId}`} data-testid="taxpayer-next-actions" className="rounded-xl border border-taxpay-border bg-taxpay-light p-3 sm:p-4">
            <h3 id={`taxpayer-next-actions-${userId}`} className="text-base font-semibold text-taxpay-text">
              {tr('Next steps from your activity', 'আপনার কার্যক্রম অনুযায়ী পরবর্তী ধাপ')}
            </h3>
            <p className="mt-1 text-sm text-taxpay-muted">
              {tr('Based on recorded activity. Dues and tax credits are not verified.',
                'সংরক্ষিত কার্যক্রমের ভিত্তিতে। বকেয়া ও কর ক্রেডিট যাচাই করা হয়নি।')}
            </p>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {nextActions.map(action => (
                <li key={action.id} className="flex min-w-0 flex-col items-start gap-2 rounded-lg border border-taxpay-border bg-white p-3">
                  <h4 className="text-sm font-semibold text-taxpay-text">
                    {action.serviceCode ? label(serviceLabels[action.serviceCode]) : tr('Explore tax payment services', 'কর পরিশোধ সেবা দেখুন')}
                  </h4>
                  <p className="text-sm text-taxpay-muted">{nextActionDescription(action, language)}</p>
                  <UiButton type="button" variant="outline" className="mt-auto px-3 text-sm"
                    onClick={() => nextActionDestination(action) === 'record' ? setSelectedRecordId(action.id) : navigate('services')}>
                    {action.kind === 'review' ? tr('View this record', 'এই রেকর্ড দেখুন') : tr('View service options', 'সেবার বিকল্প দেখুন')}
                  </UiButton>
                </li>
              ))}
            </ul>
          </section>
          {selectedRecord && (
            <TaxPayModal title={tr('Recorded activity details','নথিভুক্ত কার্যক্রমের বিস্তারিত')} onClose={()=>setSelectedRecordId(null)} hideFooter><div data-testid="demo-service-record-detail">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-taxpay-text">
                    {tr('Recorded activity details', 'নথিভুক্ত কার্যক্রমের বিস্তারিত')}
                  </h3>
                  <p className="mt-1 break-all text-sm text-taxpay-muted">{selectedRecord.recordId}</p>
                </div>
                <UiButton type="button" variant="outline" className="px-3 text-sm font-semibold"
                  onClick={() => setSelectedRecordId(null)}>{tr('Close details', 'বিস্তারিত বন্ধ করুন')}</UiButton>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ServiceCategoryTag code={selectedRecord.serviceCode}>{label(serviceLabels[selectedRecord.serviceCode])}</ServiceCategoryTag>
                {renderState(selectedRecord)}
              </div>
              <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-taxpay-muted">{tr('Recorded amount', 'নথিভুক্ত পরিমাণ')}</dt>
                  <dd className="font-semibold tabular-nums text-taxpay-text">{amount(selectedRecord.amountMinor, locale)}</dd></div>
                <div><dt className="text-taxpay-muted">{tr('Assessment year', 'করবর্ষ')}</dt>
                  <dd className="font-normal text-taxpay-text">{selectedRecord.assessmentYear ?? tr('Not applicable', 'প্রযোজ্য নয়')}</dd></div>
                <div><dt className="text-taxpay-muted">{tr('Recorded date', 'রেকর্ডের তারিখ')}</dt>
                  <dd className="font-normal text-taxpay-text"><time dateTime={selectedRecord.recordedAt}>{renderDate(selectedRecord.recordedAt)}</time></dd></div>
                <div><dt className="text-taxpay-muted">{tr('Participation', 'অংশগ্রহণ')}</dt>
                  <dd className="font-normal text-taxpay-text">{participant(selectedRecord)}</dd></div>
              </dl>
              <p className="mt-4 rounded-lg bg-taxpay-light p-3 text-sm text-taxpay-muted">
                {tr('The stored record is shown here. Treasury settlement, assessed balance and tax credit are not verified.',
                  'এখানে সংরক্ষিত রেকর্ড দেখানো হয়েছে। ট্রেজারি নিষ্পত্তি, নির্ধারিত বকেয়া ও কর ক্রেডিট যাচাই করা হয়নি।')}
              </p>
            {selectedRecord.relatedUserId&&<p className="mt-2 text-sm">{tr('Related account','সম্পর্কিত অ্যাকাউন্ট')}: {selectedRecord.relatedUserId}</p>}</div></TaxPayModal>
          )}
          {records.length === 0 ? (
            <p className="rounded-xl border border-taxpay-border bg-taxpay-surface-subtle px-4 py-6 text-sm text-taxpay-muted" role="status">
              {tr('No stored service activity is available for this account.', 'এই অ্যাকাউন্টে কোনো সংরক্ষিত সেবার কার্যক্রম নেই।')}
            </p>
          ) : (
            <>
              <div className="mt-3" data-testid="taxpay-service-record-register">
                <TaxPayTransactionGrid language={language} rows={filteredRecords} getRowKey={record=>record.recordId}
                  ariaLabel={tr('Service records','সেবার রেকর্ড')}
                  onViewRow={record=>setSelectedRecordId(record.recordId)}
                  emptyLabel={tr('No service records match your search and filters.', 'অনুসন্ধান ও ফিল্টারে কোনো সেবার রেকর্ড পাওয়া যায়নি।')}
                  toolbar={{
                    title:tr('Service record details','সেবার রেকর্ডের বিস্তারিত'),
                    count:filteredRecords.length,total:records.length,countLabel:tr('Records','রেকর্ড'),
                    search:recordSearch,onSearchChange:setRecordSearch,
                    searchLabel:tr('Search service records','সেবার রেকর্ড খুঁজুন'),
                    searchPlaceholder:tr('Search service, reference or year','সেবা, রেফারেন্স বা করবর্ষ খুঁজুন'),
                    activeFilterCount:countActiveTableFilters([recordYear,recordStatus,recordOrder==='oldest'?'oldest':'']),
                    onDownload:()=>downloadTableCsv(
                      'Sohojkor_service_records.csv',
                      [tr('Record ID','রেকর্ড আইডি'),tr('Service','সেবা'),tr('Assessment year','করবর্ষ'),tr('Date','তারিখ'),tr('Status','অবস্থা'),tr('Amount (৳)','পরিমাণ (৳)')],
                      filteredRecords.map(record=>[record.recordId,label(serviceLabels[record.serviceCode]),record.assessmentYear??'',renderDate(record.recordedAt),label(stateLabels[record.state]),amount(record.amountMinor,locale)]),
                    ),
                    downloadLabel:tr('Download service records CSV','সেবার রেকর্ড CSV ডাউনলোড'),
                    downloadDisabled:filteredRecords.length===0,
                    filters:<>
                      <TaxPayAssessmentYearFilter
                        language={language}
                        value={recordYear}
                        options={availableRecordYears}
                        onChange={setRecordYear}
                      />
                      <label className="taxpayer-transaction-filter">
                        <span>{tr('Status','অবস্থা')}</span>
                        <UiSelect aria-label={tr('Filter record status','রেকর্ডের অবস্থা ফিল্টার করুন')} className="text-sm" value={recordStatus}
                          onChange={event=>setRecordStatus(event.target.value as DemoServiceRecordState|'all')}>
                          <option value="all">{tr('All statuses','সব অবস্থা')}</option>
                          {(Object.keys(stateLabels) as DemoServiceRecordState[]).map(state=>
                            <option key={state} value={state}>{label(stateLabels[state])}</option>)}
                        </UiSelect>
                      </label>
                      <label className="taxpayer-transaction-filter">
                        <span>{tr('Sort order','ক্রম')}</span>
                        <UiSelect aria-label={tr('Sort service records','সেবার রেকর্ড সাজান')} className="text-sm" value={recordOrder}
                          onChange={event=>setRecordOrder(event.target.value as 'newest'|'oldest')}>
                          <option value="newest">{tr('Newest first','নতুন আগে')}</option>
                          <option value="oldest">{tr('Oldest first','পুরোনো আগে')}</option>
                        </UiSelect>
                      </label>
                    </>,
                    actions:(recordSearch||recordYear!=='all'||recordStatus!=='all'||recordOrder!=='newest')?
                      <UiButton type="button" variant="outline" className="text-sm" onClick={()=>{setRecordSearch('');setRecordYear('all');setRecordStatus('all');setRecordOrder('newest');}}>
                        {tr('Clear filters','ফিল্টার মুছুন')}
                      </UiButton>:undefined,
                  }}
                  cells={{
                    head:record=><TransactionSummaryCell language={language} values={[label(serviceLabels[record.serviceCode])]} secondary={record.recordId}/>,
                    date:record=><div className="space-y-0.5"><p className="font-semibold text-taxpay-text">{record.assessmentYear??tr('Not applicable','প্রযোজ্য নয়')}</p><time dateTime={record.recordedAt} className="block text-sm text-taxpay-muted">{renderDate(record.recordedAt)}</time></div>,
                    by:record=><TransactionPartyCell language={language} parties={record.participantRole==='PAYER'&&profile?[{name:label({en:profile.nameEn??record.userId,bn:profile.nameBn??record.userId})}]:[]}/>,
                    for:record=><TransactionPartyCell language={language} parties={record.participantRole!=='PAYER'&&profile?[{name:label({en:profile.nameEn??record.userId,bn:profile.nameBn??record.userId})}]:[]}/>,
                    status:record=>renderState(record),
                    amount:record=><p className="font-semibold tabular-nums whitespace-nowrap">{amount(record.amountMinor,locale)}</p>
                  }}/>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
};

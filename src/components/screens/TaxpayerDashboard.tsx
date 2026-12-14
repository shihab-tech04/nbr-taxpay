import React, { useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowRight, FileCheck2 } from 'lucide-react';
import '../../styles/taxpay-dashboard-bento.css';
import {
  TaxPayTransactionGrid,
  TransactionPartyCell,
  TransactionSummaryCell,
} from '../ui/TaxPayTransactionGrid';
import {
  TaxPayActiveFilterChips,
  TaxPayAssessmentYearFilter,
  TaxPayOfficeRegisterFilters,
  TaxPayOfficeRegisterFooter,
  TaxPayOfficeRegisterToolbar,
  TaxPayTableState,
} from '../ui/TaxPayDataTable';
import { countActiveTableFilters } from '../../utils/unifiedTableHelpers';
import { type ServiceCategoryCode } from '../ui/ServiceCategoryTag';
import { TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import { UiButton, UiSelect } from '../ui/Controls';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { tableStatusBadgeClass } from '../../services/tableStatusGroup';
import { receiptParties } from '../../services/transactionReceiptParties';
import { paymentStatusLabel } from '../../services/paymentStatusDisplay';
import { taxpayerPreviewReceipts } from '../../services/taxpayerEvidence';
import { isReturningTaxpayer, taxpayerGreeting } from '../../services/taxpayerGreeting';
import type { PaymentFormDraft } from '../../services/accountPaymentFormDrafts';
import { ASSESSMENT_YEARS } from '../../data/mockData';
import { CATEGORY_LABELS } from '../../data/paymentHeads';
import { illustrativeDashboardYears } from '../../data/dashboardIllustrativeExample';
import { formatUiDateOnly, formatUiDateTime } from '../../utils/timeFormat';
import { AccountActivitySummary, type AccountActivityOverviewSnapshot } from './AccountActivitySummary';
import { AuthenticatedDashboardPosition } from './AuthenticatedDashboardPosition';
import { CorrectionInquiries } from './CorrectionInquiries';
import { DashboardPaymentDrafts } from './DashboardPaymentDrafts';
import { PreviewDashboardBento } from './PreviewDashboardBento';
import { AuthenticatedTaxpayerOverview } from './taxpayer-dashboard/AuthenticatedTaxpayerOverview';
import {
  classifyDashboardCategory,
  DashboardDemoAnalyticsSection,
  exportDashboardRecordsCsv,
  type DashboardCategory,
} from './taxpayer-dashboard/DashboardDemoAnalyticsSection';

const fmt = (v: number) => new Intl.NumberFormat('en-BD').format(v);

export const TaxpayerDashboard: React.FC<{
  onResumePaymentDraft?: (draft: PaymentFormDraft) => void;
}> = ({ onResumePaymentDraft }) => {
  const {
    language,
    receipts,
    taxpayerProfile,
    demoUser,
    previewAccount,
    userRole,
    navigate,
    selectReceipt,
    openAllTaxPayments,
  } = useTaxState();
  const { user } = useAccountIdentity();
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);
  const registeredName =
    typeof user?.user_metadata?.taxpay_display_name === 'string'
      ? user.user_metadata.taxpay_display_name.trim()
      : '';
  const visibleName =
    registeredName || (previewAccount ? (bn ? previewAccount.nameBn : previewAccount.nameEn) : '');
  const greeting = taxpayerGreeting(
    language,
    new Date().getHours(),
    visibleName,
    Boolean(previewAccount) || isReturningTaxpayer(user?.created_at, user?.last_sign_in_at),
  );
  const serviceName = (code: ServiceCategoryCode) =>
    code === 'TRAVEL_TAX'
      ? tr('Travel tax', 'ভ্রমণ কর')
      : (CATEGORY_LABELS[code]?.[language] ?? code);

  const [yearChoice, setYearChoice] = useState<string | null>(null);
  const [exampleMode] = useState(false);
  const accountYears = user
    ? [...new Set(['2026-2027', ...ASSESSMENT_YEARS, ...illustrativeDashboardYears])]
    : ASSESSMENT_YEARS;
  const defaultYear = user ? '2026-2027' : ASSESSMENT_YEARS[0] || '2026-2027';
  const year = yearChoice && accountYears.includes(yearChoice) ? yearChoice : defaultYear;
  const setYear = (value: string) => setYearChoice(value);
  const [followupTab, setFollowupTab] = useState<'drafts' | 'requests'>('drafts');
  const [category, setCategory] = useState<DashboardCategory>('all');
  const [query, setQuery] = useState('');
  const [tableFiltersOpen, setTableFiltersOpen] = useState(false);

  const exampleRecords = useMemo(
    () =>
      taxpayerPreviewReceipts(receipts, taxpayerProfile.tin, userRole, demoUser, Boolean(user)).filter(
        (r) => r.assessmentYear === year,
      ),
    [receipts, taxpayerProfile.tin, userRole, demoUser, user, year],
  );
  const records = exampleRecords.filter(
    (r) =>
      (category === 'all' || classifyDashboardCategory(String(r.paymentCategory)) === category) &&
      [r.challanNo, r.tokenNumber, r.paymentCategory]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const demoTotalAmount = exampleRecords.reduce((sum, r) => sum + r.totalAmount, 0);
  const latestDemoRecord = exampleRecords[0] ?? null;

  const focusCorrectionRequests = () => {
    const target = document.getElementById('dashboard-correction-requests');
    if (!target) {
      navigate('corrections');
      return;
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.focus({ preventScroll: true });
  };

  const focusSavedDrafts = () => {
    flushSync(() => setFollowupTab('drafts'));
    const target = document.getElementById('taxpayer-dashboard-draft-section');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target?.focus({ preventScroll: true });
  };

  const serviceShortcut = (
    <section
      className="taxpayer-services-shortcut rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5"
      aria-labelledby="taxpayer-dashboard-services-title"
    >
      <div>
        <h2 id="taxpayer-dashboard-services-title" className="text-lg font-semibold text-taxpay-text">
          {tr('Tax payment services', 'কর পরিশোধ সেবা')}
        </h2>
        <p className="mt-1 text-sm text-taxpay-muted">
          {tr(
            'Choose Tax with Return or Other Tax, then select an applicable payment type.',
            'প্রথমে রিটার্নসহ কর অথবা অন্যান্য কর বেছে নিন। এরপর প্রযোজ্য কর পরিশোধের ধরন নির্বাচন করুন।',
          )}
        </p>
      </div>
      <UiButton type="button" variant="outline" className="text-sm" onClick={() => navigate('services')}>
        {tr('View payment services', 'পরিশোধ সেবাসমূহ দেখুন')}
        <ArrowRight size={16} aria-hidden="true" />
      </UiButton>
    </section>
  );

  if (previewAccount && demoUser && !user) {
    return (
      <PreviewDashboardBento
        key={previewAccount.id}
        profileId={previewAccount.id}
        demoUserId={demoUser.id}
        name={visibleName}
        language={language}
        onNavigate={(route, params) => navigate(route, params)}
        onPay={() => openAllTaxPayments()}
        onResumePaymentDraft={onResumePaymentDraft}
      />
    );
  }

  const renderAuthenticatedOverview = (snapshot: AccountActivityOverviewSnapshot) =>
    user ? (
      <AuthenticatedTaxpayerOverview
        snapshot={snapshot}
        language={language}
        visibleName={visibleName}
        followupTab={followupTab}
        onSelectFollowupTab={setFollowupTab}
        onNavigate={(route, params) => navigate(route, params)}
        onOpenAllTaxPayments={openAllTaxPayments}
        onFocusSavedDrafts={focusSavedDrafts}
        onFocusCorrectionRequests={focusCorrectionRequests}
        onResumePaymentDraft={onResumePaymentDraft}
      />
    ) : null;

  return (
    <TaxpayerPageShell
      data-dashboard-view="true"
      className={`taxpayer-workspace mx-auto max-w-7xl space-y-4 pb-12 ${bn ? 'font-bengali' : ''}`}
    >
      <section aria-label={tr('Welcome', 'স্বাগতম')} className="space-y-1 px-1">
        <p className="text-sm text-taxpay-muted">{greeting.salutation}</p>
        <p className="text-lg font-semibold text-taxpay-text">{greeting.welcome}</p>
      </section>
      {user ? (
        <TaxpayerPageHeading
          className="taxpayer-dashboard-header taxpayer-dashboard-header--overview"
          title={tr('Your tax overview', 'আপনার করের সারসংক্ষেপ')}
          description={tr(
            'Payments, recipients and follow-ups for your assessment year.',
            'আপনার করবর্ষের পেমেন্ট, প্রাপক ও পরবর্তী করণীয়।',
          )}
          actions={
            <label className="taxpay-unified-year">
              {tr('Assessment year', 'করবর্ষ')}
              <UiSelect
                aria-label={tr('Assessment year', 'করবর্ষ')}
                className="!w-auto text-sm"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              >
                {accountYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </UiSelect>
            </label>
          }
        />
      ) : (
        <TaxpayerPageHeading
          className="taxpayer-dashboard-header taxpayer-dashboard-header--overview"
          title={tr('Overview', 'সংক্ষিপ্ত বিবরণ')}
          description={
            previewAccount
              ? `${tr('User ID', 'ইউজার আইডি')}: ${previewAccount.id}`
              : tr(
                  'Payments, recipients and follow-ups for your assessment year.',
                  'আপনার করবর্ষের পেমেন্ট, প্রাপক ও পরবর্তী করণীয়।',
                )
          }
          actions={
            <label className="taxpay-unified-year">
              {tr('Assessment year', 'করবর্ষ')}
              <UiSelect
                aria-label={tr('Assessment year', 'করবর্ষ')}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="!w-auto text-sm"
              >
                {accountYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </UiSelect>
            </label>
          }
        />
      )}
      {user ? (
        <>
          <AccountActivitySummary
            ownerUid={user.id}
            language={language}
            dashboardYear={year}
            onDashboardYearChange={setYear}
            onNavigate={(route) => navigate(route)}
            onOpenCorrections={focusCorrectionRequests}
            renderSharedOverview={renderAuthenticatedOverview}
          />
          <CorrectionInquiries authenticatedUserId={user.id} language={language} dashboard />
          {serviceShortcut}
          <p className="text-sm text-taxpay-muted" role="status">
            {tr(
              'Verified tax totals and posted tax credits for this year are not linked to this account. Check your tax ledger below for available records.',
              'এই করবর্ষের যাচাইকৃত করের পরিমাণ ও নথিভুক্ত কর ক্রেডিট এই অ্যাকাউন্টে যুক্ত নেই। পাওয়া তথ্য দেখতে নিচের কর লেজার দেখুন।',
            )}
          </p>
          <AuthenticatedDashboardPosition
            language={language}
            year={year}
            years={accountYears}
            exampleMode={exampleMode}
            onSelectYear={setYear}
            onNavigate={(route) => navigate(route)}
            onOpenCorrections={focusCorrectionRequests}
          />
        </>
      ) : (
        <>
          <div className="taxpay-bento-grid taxpay-bento-grid--single-feature" data-testid="taxpayer-overview-bento" data-shared-dashboard="true">
            <section
              className="taxpay-bento-hero taxpay-bento-summary w-full"
              aria-label={tr('Payment and request summary', 'পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
            >
              <div className="taxpay-overview-feature">
                <p className="taxpay-overview-feature__eyebrow">
                  <FileCheck2 size={17} aria-hidden="true" />
                  {tr('Payment activity', 'পেমেন্ট কার্যক্রম')} · {year}
                </p>
                <h2>{tr('Payments at a glance', 'এক নজরে আপনার পেমেন্ট')}</h2>
                <p className="taxpay-overview-feature__source" data-testid="dashboard-source-indicator">
                  {tr(
                    'Sample workspace preview — not official payments or tax credits',
                    'নমুনা ওয়ার্কস্পেস প্রিভিউ — সরকারি পেমেন্ট বা কর ক্রেডিট নয়',
                  )}
                </p>
                <div className="taxpay-overview-feature__main">
                  <div className="taxpay-overview-feature__amount">
                    <strong className="tabular-nums" data-testid="dashboard-overview-total">
                      {exampleRecords.length ? `৳ ${fmt(demoTotalAmount)}` : '—'}
                    </strong>
                    <p role="status">
                      {latestDemoRecord
                        ? tr(
                            `Latest payment activity: ৳ ${fmt(latestDemoRecord.totalAmount)} · ${formatUiDateOnly(latestDemoRecord.createdAt, language)}`,
                            `সর্বশেষ পেমেন্ট কার্যক্রম: ৳ ${fmt(latestDemoRecord.totalAmount)} · ${formatUiDateOnly(latestDemoRecord.createdAt, language)}`,
                          )
                        : tr(
                            'No recorded payment activity for this assessment year.',
                            'এই করবর্ষে কোনো নথিভুক্ত পেমেন্ট কার্যক্রম নেই।',
                          )}
                    </p>
                  </div>
                </div>
                <UiButton
                  type="button"
                  variant="outline"
                  className="taxpay-overview-feature__action"
                  onClick={() => navigate('history')}
                >
                  {tr('View payment history', 'পেমেন্ট ইতিহাস দেখুন')}
                  <ArrowRight size={16} aria-hidden="true" />
                </UiButton>
              </div>
            </section>
          </div>
          {previewAccount && (
            <section
              className="taxpay-bento-hero"
              aria-label={tr('Payment shortcuts', 'পেমেন্টের শর্টকাট')}
            >
              <h2>{tr('What would you like to do?', 'আপনি কী করতে চান?')}</h2>
              <p>
                {tr(
                  'Use the existing payment journey or start separate travel tax.',
                  'বিদ্যমান পেমেন্ট যাত্রা অথবা পৃথক ভ্রমণ কর শুরু করুন।',
                )}
              </p>
              <div className="taxpay-bento-hero__actions">
                <UiButton
                  type="button"
                  variant="outline"
                  className="taxpay-bento-hero__secondary"
                  onClick={() => openAllTaxPayments()}
                >
                  {tr('Pay tax', 'কর পরিশোধ')}
                  <ArrowRight size={16} aria-hidden="true" />
                </UiButton>
              </div>
            </section>
          )}
          {previewAccount && onResumePaymentDraft && (
            <div className="taxpay-bento-drafts">
              <DashboardPaymentDrafts language={language} onResume={onResumePaymentDraft} />
            </div>
          )}
          <DashboardDemoAnalyticsSection
            language={language}
            exampleRecords={exampleRecords}
            records={records}
            category={category}
            onSelectCategory={setCategory}
            onNavigate={(route) => navigate(route)}
            serviceShortcut={serviceShortcut}
          />
          <section
            className="taxpayer-records-panel taxpay-office-register-frame rounded-2xl border border-taxpay-border bg-white shadow-[0_1px_0_rgba(0,0,0,0.05)]"
            aria-labelledby="transactions-heading"
          >
            <TaxPayOfficeRegisterToolbar
              id="transactions-heading"
              language={language}
              title={tr('Payment & transaction records', 'পেমেন্ট ও লেনদেন রেকর্ড')}
              description={tr('Select a record to view its status', 'অবস্থা দেখতে একটি রেকর্ড নির্বাচন করুন')}
              count={records.length}
              total={exampleRecords.length}
              countLabel={records.length === 1 ? tr('record', 'রেকর্ড') : tr('records', 'রেকর্ড')}
              searchValue={query}
              searchLabel={tr('Search transactions', 'লেনদেন খুঁজুন')}
              searchPlaceholder={tr('Search reference or type', 'রেফারেন্স বা খাত খুঁজুন')}
              onSearchChange={setQuery}
              filtersOpen={tableFiltersOpen}
              onToggleFilters={() => setTableFiltersOpen((open) => !open)}
              filterLabel={tr('Filter', 'ফিল্টার')}
              activeFilterCount={countActiveTableFilters([category, year !== defaultYear ? year : ''])}
              onDownload={() => exportDashboardRecordsCsv(records, language)}
              downloadLabel={tr('Download transactions CSV', 'লেনদেনের CSV ডাউনলোড')}
              downloadDisabled={!records.length}
              actions={
                <UiButton
                  type="button"
                  variant="outline"
                  className="px-3 text-sm"
                  onClick={() => navigate('history')}
                >
                  {tr('Open transaction history', 'লেনদেনের ইতিহাস খুলুন')}
                  <ArrowRight size={16} aria-hidden="true" />
                </UiButton>
              }
            />
            <TaxPayOfficeRegisterFilters open={tableFiltersOpen}>
              <TaxPayAssessmentYearFilter
                language={language}
                value={year}
                options={accountYears}
                includeAll={false}
                onChange={setYear}
              />
              <label className="taxpayer-transaction-filter">
                <span>{tr('Category', 'খাত')}</span>
                <UiSelect
                  aria-label={tr('Filter by category', 'খাত অনুযায়ী ফিল্টার')}
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DashboardCategory)}
                >
                  <option value="all">{tr('All categories', 'সব খাত')}</option>
                  <option value="income">{tr('Income tax', 'আয়কর')}</option>
                  <option value="tds">{tr('Source tax', 'উৎসে কর')}</option>
                  <option value="ait">{tr('Advance tax', 'অগ্রিম কর')}</option>
                  <option value="travel">{tr('Travel tax', 'ভ্রমণ কর')}</option>
                  <option value="other">{tr('Other tax', 'অন্যান্য কর')}</option>
                </UiSelect>
              </label>
            </TaxPayOfficeRegisterFilters>
            <TaxPayActiveFilterChips
              language={language}
              clearLabel={tr('Clear filters', 'ফিল্টার মুছুন')}
              onClear={() => {
                setQuery('');
                setCategory('all');
              }}
              filters={[
                ...(query.trim()
                  ? [
                      {
                        key: 'search',
                        label: tr('Search: ', 'অনুসন্ধান: ') + query.trim(),
                        onRemove: () => setQuery(''),
                      },
                    ]
                  : []),
                ...(category !== 'all'
                  ? [
                      {
                        key: 'category',
                        label: category,
                        onRemove: () => setCategory('all'),
                      },
                    ]
                  : []),
              ]}
            />
            {records.length ? (
              <TaxPayTransactionGrid language={language} rows={records.slice(0,10)}
                getRowKey={(r) => r.id}
                ariaLabel={tr('Payment and transaction records', 'পেমেন্ট ও লেনদেন রেকর্ড')}
                testId="taxpayer-dashboard-transaction-table"
                mobileTestId="taxpayer-dashboard-mobile-records"
                onViewRow={(r) => selectReceipt(r.id)}
                cells={{
                  head: (r) => (
                    <TransactionSummaryCell
                      language={language}
                      values={[
                        ...new Set(
                          r.allocationItems?.length
                            ? r.allocationItems.map((a) =>
                                language === 'bn' ? a.paymentServiceBn : a.paymentServiceEn,
                              )
                            : r.items.map((a) => a.headNameEn),
                        ),
                      ]}
                      secondary={serviceName(r.paymentCategory)}
                      reference={r.challanNo}
                    />
                  ),
                  date: (r) => (
                    <div className="space-y-1">
                      <time dateTime={r.createdAt}>{formatUiDateTime(r.createdAt, language)}</time>
                      <TransactionSummaryCell
                        language={language}
                        values={[
                          ...new Set(
                            r.allocationItems?.length
                              ? r.allocationItems.map((a) => a.assessmentYear)
                              : r.paymentCategory === 'TRAVEL_TAX'
                                ? []
                                : [r.assessmentYear],
                          ),
                        ]}
                      />
                    </div>
                  ),
                  by: (r) => (
                    <TransactionPartyCell
                      language={language}
                      parties={r.payerName ? [{ name: r.payerName, tin: r.payerTin }] : []}
                    />
                  ),
                  for: (r) => (
                    <TransactionPartyCell
                      language={language}
                      parties={receiptParties(r, language)}
                    />
                  ),
                  status: (r) => (
                    <span
                      className={tableStatusBadgeClass(
                        r.isSimulatedDemo &&
                          (r.treasuryStatus === 'TREASURY_SCROLLED' ||
                            r.treasuryStatus === 'GATEWAY_SUCCESS')
                          ? 'NOT_VERIFIED'
                          : r.treasuryStatus,
                      )}
                    >
                      {r.isSimulatedDemo &&
                      (r.treasuryStatus === 'TREASURY_SCROLLED' ||
                        r.treasuryStatus === 'GATEWAY_SUCCESS')
                        ? tr('Treasury status not verified', 'ট্রেজারির অবস্থা যাচাই হয়নি')
                        : paymentStatusLabel(r.treasuryStatus, language, Boolean(r.isSimulatedDemo))}
                    </span>
                  ),
                  amount: (r) => (
                    <p className="font-semibold tabular-nums whitespace-nowrap">
                      ৳ {fmt(r.totalAmount)}
                    </p>
                  ),
                }}
              />
            ) : (
              <TaxPayTableState
                title={tr('No matching transactions', 'মিল পাওয়া যায়নি')}
                description={tr('Try another assessment year or category.', 'অন্য করবর্ষ বা খাত নির্বাচন করুন।')}
              />
            )}
            <TaxPayOfficeRegisterFooter
              shown={Math.min(records.length, 10)}
              total={exampleRecords.length}
              labels={{
                showing: tr('Showing', 'দেখানো হচ্ছে'),
                of: tr('of', 'মোট'),
                records: exampleRecords.length === 1 ? tr('record', 'রেকর্ড') : tr('records', 'রেকর্ড'),
              }}
            />
          </section>
        </>
      )}
    </TaxpayerPageShell>
  );
};

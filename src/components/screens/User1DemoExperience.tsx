import { ReceivedPaymentNoticeRegister } from './ReceivedPaymentNoticeRegister';
import { usePreviewCorrectionRegister } from '../../services/previewCorrections';
import {
  TaxPayActiveFilterChips,
  TaxPayOfficeRegisterToolbar,
  TaxPayTablePagination,
  TaxPayTableState,
} from '../ui/TaxPayDataTable';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TaxPayTransactionGrid, TransactionSummaryCell, TransactionPartyCell, type TransactionParty } from '../ui/TaxPayTransactionGrid';
import { tableStatusBadgeClass } from '../../services/tableStatusGroup';
import { PaymentStatusBadge } from '../ui/PaymentStatusBadge';
import {
  buildPaymentStatusHistory,
  canonicalPaymentStatusLabel,
  matchLinkedCasesForTransaction,
  resolvePaymentLifecycleStatus,
  type CanonicalPaymentStatus,
} from '../../services/paymentStatusLifecycle';
import { maskTransactionPassport } from '../../services/transactionTableSummary';
import '../../styles/taxpay-dashboard-bento.css';
import { countActiveTableFilters } from '../../utils/unifiedTableHelpers';
import { UiButton } from '../ui/Controls';
import { useTaxState } from '../../services/taxState';
import { TaxPayModal } from '../ui/TaxPayModal';
import { chooseDashboardChartSource, type DashboardChartSource, type DashboardChartService } from './dashboardBentoAnalytics';
import type { PaymentFormDraft } from '../../services/accountPaymentFormDrafts';
import { LegacyPaymentRecovery } from './PaymentHistory';
import { CorrectionRequests } from './CorrectionRequests';
import { activePreviewSession } from '../../services/previewAccountSession';
import { DEMO_USERS } from '../../data/demoUsers';
import { ASSESSMENT_YEARS } from '../../data/taxConstants';
import { formatUiDateTime } from '../../utils/timeFormat';
import { User1TaxpayerProfile } from './User1TaxpayerProfile';
import { activityPaymentBeneficiaries } from '../../services/activityPaymentBeneficiaries';
import { activityPaymentPayer } from '../../services/activityPaymentPayer';
import { paymentTagGroupLabels, type PaymentTagGroup } from '../../services/beneficiaryPaymentTags';
import { TaxpayerActivityTabs, TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import { taxpayerGreeting } from '../../services/taxpayerGreeting';
import { initialActivityYear, compareActivityNewestFirst, selectActivitySource, allowLocalActivityExamples } from '../../services/activityYearScope';
import { type TaxAccountEvent } from './EventBasedTaxLedger';
import { normalizeDrilldownYear, serviceDrilldownLabel } from '../../utils/dashboardHistoryDrilldown';
import {
  STORY_EVENTS,
  STORY_KIND_LABELS,
  STORY_PANEL_CLASS,
  STORY_STATE_LABELS,
  formatStoryAmount,
  formatStoryDate,
  storyYearSummary,
  type StoryKind,
  type StoryRecordItem,
  type StoryState,
} from './user1-demo/storyFixture';
import { User1JourneySection, User1NotificationsSection } from './user1-demo/User1JourneyAndPrefs';
import { User1DocumentsSection, User1ExceptionsSection } from './user1-demo/User1DocumentsAndExceptions';
import { User1OverviewSection } from './user1-demo/User1OverviewSection';
import { User1LedgerSection, User1TransactionDetailModal } from './user1-demo/User1LedgerAndModals';
import {
  buildScenarioLedgerEvents,
  buildSqlActivityRows,
  buildSqlLedgerEvents,
  exportUser1HistoryCsv,
  filterUser1HistoryRows,
  getUser1PageHeaderCopy,
  resolveVisibleLedgerTotals,
} from './user1-demo/user1ActivityBuilders';
import { useUser1SqlAndTagData } from './user1-demo/useUser1SqlAndTagData';
import {
  User1TransactionBeneficiaryCell,
  User1TransactionFilterFields,
  User1YearSelect,
} from './user1-demo/User1TransactionFiltersAndCells';

export { user1DemoRoutes } from '../../config/user1DemoRoutes';

export const User1DemoExperience: React.FC<{
  route: string;
  activityTabs?: boolean;
  onResumePaymentDraft?: (draft: PaymentFormDraft) => void;
}> = ({ route, activityTabs = false, onResumePaymentDraft }) => {
  const { navigate, language, routeParams, openAllTaxPayments, previewAccount, startPaymentReuse } = useTaxState();
  const bn = language === 'bn';
  const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const localQaScenario = localHost && new URLSearchParams(window.location.search).get('qaScenario') === '1';
  const activeOwner = (previewAccount?.id && DEMO_USERS[previewAccount.id]) || DEMO_USERS.user1;
  const activeOwnerId = activeOwner.id;
  const activeOwnerTin = activeOwner.tin;
  const authorizedPreviewScenario = Boolean(previewAccount?.id && previewAccount.id === activeOwnerId && activePreviewSession()?.profileId === activeOwnerId);
  const showIllustrativeRecords = allowLocalActivityExamples(localHost, Boolean(previewAccount), localQaScenario);
  const historicalCorrectionRecords = localQaScenario
    ? STORY_EVENTS.filter((x) => x.state === 'POSTED' && ['income', 'ait', 'tds', 'travel'].includes(x.kind)).map((x) => ({
        reference: x.ref,
        year: x.year,
        amount: x.amount,
        title: x.title,
      }))
    : [];
  const recordedCorrections = usePreviewCorrectionRegister(
    authorizedPreviewScenario ? activeOwnerId : null,
    authorizedPreviewScenario && !localQaScenario && ['taxpayer_home', 'dashboard', 'history', 'ledger', 'certificates'].includes(route),
  );
  const greeting = taxpayerGreeting(language, new Date().getHours(), bn ? activeOwner.nameBn : activeOwner.nameEn, true);
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

  const [paymentTagFilter, setPaymentTagFilter] = useState<'all' | PaymentTagGroup | 'own'>('all');
  const [beneficiaryFilter, setBeneficiaryFilter] = useState('all');
  const [transactionFiltersExpanded, setTransactionFiltersExpanded] = useState(false);

  const [year, setYear] = useState<string>(() => {
    const initial = new URLSearchParams(window.location.search).get('scenarioYear');
    return typeof initial === 'string' && /^20\d{2}-20\d{2}$/.test(initial)
      ? initial
      : !showIllustrativeRecords || ((route === 'taxpayer_home' || route === 'dashboard') && !localQaScenario && !authorizedPreviewScenario)
        ? '2026-2027'
        : '2025-2026';
  });
  const [historyYear, setHistoryYear] = useState(() =>
    initialActivityYear(new URLSearchParams(window.location.search).get('scenarioYear'), year, authorizedPreviewScenario && !localQaScenario, false),
  );
  const readCorrectionYear = () => new URLSearchParams(window.location.search).get('correctionYear')?.match(/^20\d{2}-20\d{2}$/)?.[0] ?? 'all';
  const [correctionYear, setCorrectionYear] = useState<string>(readCorrectionYear);
  useEffect(() => {
    if (route === 'corrections') setCorrectionYear(typeof routeParams?.correctionRequestId === 'string' ? 'all' : readCorrectionYear());
    if (route === 'taxpayer_home' || route === 'dashboard') {
      const explicitYear = new URLSearchParams(window.location.search).get('scenarioYear');
      if (typeof explicitYear === 'string' && /^20\d{2}-20\d{2}$/.test(explicitYear)) {
        setYear(explicitYear);
      }
    }
  }, [route, routeParams?.correctionRequestId]);

  const [overviewSourceChoice, setOverviewSourceChoice] = useState<{ year: string; source: DashboardChartSource } | null>(null);
  const [simulationLedgerSession, setSimulationLedgerSession] = useState<string | null>(null);
  const [simulationLedgerYear, setSimulationLedgerYear] = useState('all');
  const [ledgerYear, setLedgerYear] = useState<string>(() =>
    showIllustrativeRecords || /^20\d{2}-20\d{2}$/.test(new URLSearchParams(window.location.search).get('scenarioYear') ?? '') ? year : 'all',
  );
  const [documentSearch, setDocumentSearch] = useState('');
  const [documentYear, setDocumentYear] = useState<string>(() =>
    new URLSearchParams(window.location.search).get('scenarioYear')?.match(/^20\d{2}-20\d{2}$/)?.[0] ?? 'all',
  );
  useEffect(() => {
    if (route === 'certificates') {
      setDocumentYear(new URLSearchParams(window.location.search).get('scenarioYear')?.match(/^20\d{2}-20\d{2}$/)?.[0] ?? 'all');
    }
  }, [route]);
  const [caseFiltersExpanded, setCaseFiltersExpanded] = useState(false);
  const [caseSearch, setCaseSearch] = useState('');
  const [caseStatus, setCaseStatus] = useState<StoryState | 'all'>('all');
  const [savedDraftCount, setSavedDraftCount] = useState<number | null>(null);
  const [draftHelpVisible, setDraftHelpVisible] = useState(false);
  const [followupTab, setFollowupTab] = useState<'drafts' | 'requests'>('requests');
  const [kind, setKind] = useState<StoryKind | 'all'>('all');
  const [status, setStatus] = useState<CanonicalPaymentStatus | 'all'>('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [reviewFilter, setReviewFilter] = useState<StoryState[] | null>(null);
  const [dashboardHistorySource, setDashboardHistorySource] = useState<DashboardChartSource | 'all'>('all');
  const [dashboardHistoryService, setDashboardHistoryService] = useState<DashboardChartService | 'all'>('all');
  const [dashboardHistoryCompletedOnly, setDashboardHistoryCompletedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [selected, setSelectedState] = useState<StoryRecordItem | null>(null);
  const [correctionTarget, setCorrectionTarget] = useState<StoryRecordItem | null>(null);
  const detailOpenerRef = useRef<HTMLElement | null>(null);
  const correctionOpenerRef = useRef<HTMLElement | null>(null);

  const { savedTagPeople, tagLoadState, sqlPayments, sqlLoadError, sqlLoading, retryRecordedPayments } = useUser1SqlAndTagData({
    route,
    previewAccountId: previewAccount?.id,
    authorizedPreviewScenario,
    onResetPage: () => setHistoryPage(1),
  });

  const transactionBeneficiaries = (item: StoryRecordItem) => activityPaymentBeneficiaries(item, savedTagPeople, language);
  const transactionPayer = (item: StoryRecordItem) =>
    activityPaymentPayer(item, item.kind === 'income' ? { name: bn ? activeOwner.nameBn : activeOwner.nameEn, tin: activeOwnerTin } : null);
  const payerName = (item: StoryRecordItem) => transactionPayer(item)?.name ?? tr('Not recorded', 'তথ্য নেই');
  const paymentTagLabel = (group: PaymentTagGroup | 'own') => (group === 'own' ? tr('My tax', 'নিজের কর') : paymentTagGroupLabels[group][language]);

  const changeYear = (nextYear: string) => {
    if (route === 'history') setHistoryYear(nextYear);
    if (route === 'corrections') {
      setCorrectionYear(nextYear);
      const url = new URL(window.location.href);
      if (nextYear === 'all') url.searchParams.delete('correctionYear');
      else url.searchParams.set('correctionYear', nextYear);
      window.history.replaceState(window.history.state, '', url);
      return;
    }
    if (nextYear !== 'all') {
      setYear(nextYear);
      setLedgerYear(nextYear);
    }
    setMonthFilter('all');
    const url = new URL(window.location.href);
    url.searchParams.set('scenarioYear', nextYear);
    url.searchParams.delete('monthFilter');
    window.history.replaceState(window.history.state, '', url);
  };

  const chooseHistoryMonth = (month: string) => {
    if (month !== 'all' && !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return;
    setMonthFilter(month);
    const url = new URL(window.location.href);
    if (month === 'all') url.searchParams.delete('monthFilter');
    else url.searchParams.set('monthFilter', month);
    window.history.replaceState(window.history.state, '', url);
  };

  useEffect(() => {
    if (route !== 'history') return;
    const drilldownYear = normalizeDrilldownYear(routeParams.dashboardYear);
    const scopedDrilldown =
      Boolean(drilldownYear) ||
      routeParams.dashboardSource === 'recorded' ||
      routeParams.dashboardSource === 'example' ||
      Array.isArray(routeParams.reviewStatuses) ||
      typeof routeParams.monthFilter === 'string' ||
      typeof routeParams.categoryFilter === 'string' ||
      typeof routeParams.dashboardService === 'string' ||
      typeof routeParams.dashboardTagFilter === 'string' ||
      typeof routeParams.dashboardRecipientTin === 'string';
    setHistoryYear(
      drilldownYear ??
        initialActivityYear(new URLSearchParams(window.location.search).get('scenarioYear'), year, authorizedPreviewScenario && !localQaScenario, scopedDrilldown),
    );
    if (routeParams.dashboardSource === 'recorded' || routeParams.dashboardSource === 'example') {
      setKind('all');
      setStatus('all');
      setQuery('');
      setMonthFilter('all');
      setReviewFilter(null);
    }
    const category = routeParams.categoryFilter;
    if (['income', 'tds', 'ait', 'travel'].includes(String(category))) setKind(category as StoryKind);
    const month = routeParams.monthFilter;
    setMonthFilter(typeof month === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ? month : 'all');
    const statuses = routeParams.reviewStatuses;
    if (Array.isArray(statuses) && statuses.length && statuses.every((x: unknown) => ['PENDING', 'FAILED', 'REVERSED', 'DISPUTED', 'REQUESTED'].includes(String(x)))) {
      setReviewFilter(statuses as StoryState[]);
      setStatus('all');
    } else setReviewFilter(null);
    const tagValue = routeParams.dashboardTagFilter;
    setPaymentTagFilter(
      ['family', 'friends', 'clients', 'others', 'own', 'unassigned'].includes(String(tagValue)) ? (tagValue as PaymentTagGroup | 'own') : 'all',
    );
    setDashboardHistorySource(
      routeParams.dashboardSource === 'recorded' || (showIllustrativeRecords && routeParams.dashboardSource === 'example')
        ? (routeParams.dashboardSource as DashboardChartSource)
        : 'all',
    );
    setDashboardHistoryCompletedOnly(routeParams.dashboardOnlyCompleted === true);
    setDashboardHistoryService(
      ['income', 'tds', 'ait', 'other', 'travel'].includes(String(routeParams.dashboardService))
        ? (routeParams.dashboardService as DashboardChartService)
        : 'all',
    );
    const dashboardRecipientTin = String(routeParams.dashboardRecipientTin ?? '');
    setBeneficiaryFilter(/^\d{12,13}$/.test(dashboardRecipientTin) ? dashboardRecipientTin : 'all');
  }, [route, routeParams]);

  const setSelected = (item: StoryRecordItem | null) => {
    if (item) {
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (active && !active.closest('.taxpay-modal__overlay')) detailOpenerRef.current = active;
    }
    setSelectedState(item);
  };

  const closeCorrectionModal = () => {
    setCorrectionTarget(null);
    const opener = correctionOpenerRef.current;
    correctionOpenerRef.current = null;
    if (opener?.isConnected) {
      window.requestAnimationFrame(() => {
        if (opener.isConnected) opener.focus({ preventScroll: true });
      });
    }
  };

  const sqlRows = useMemo<StoryRecordItem[]>(() => buildSqlActivityRows(sqlPayments, activeOwnerId, activeOwnerTin), [sqlPayments, activeOwnerId, activeOwnerTin]);
  const activityRecords = useMemo(() => selectActivitySource(sqlRows, STORY_EVENTS, showIllustrativeRecords), [sqlRows, showIllustrativeRecords]);
  const availableYears = useMemo(
    () =>
      [
        ...new Set([
          '2026-2027',
          ...ASSESSMENT_YEARS,
          ...( /^20\d{2}-20\d{2}$/.test(year) ? [year] : []),
          ...activityRecords
            .flatMap((row) => (row.years?.length ? row.years : [row.year]))
            .filter((value) => /^20\d{2}-20\d{2}$/.test(value)),
        ]),
      ].sort((a, b) => b.localeCompare(a)),
    [activityRecords, year],
  );
  const totals = (showIllustrativeRecords ? storyYearSummary(year) : null) ?? {
    year,
    liability: 0,
    tds: 0,
    ait: 0,
    direct: 0,
    travel: 0,
    applied: 0,
    outstanding: 0,
    pending: 0,
    failed: 0,
    disputed: 0,
    posted: 0,
  };
  const scoped = useMemo(() => activityRecords.filter((x) => (x.years ? x.years.includes(year) : x.year === year)), [activityRecords, year]);
  const historyScoped = useMemo(
    () => (historyYear === 'all' ? activityRecords : activityRecords.filter((row) => (row.years ? row.years.includes(historyYear) : row.year === historyYear))),
    [historyYear, activityRecords],
  );
  const dashboardChartRecords = activityRecords;
  const overviewSource = (localQaScenario
    ? overviewSourceChoice?.year === year
      ? overviewSourceChoice.source
      : chooseDashboardChartSource(dashboardChartRecords, year, savedTagPeople, DEMO_USERS.user1.tin)
    : 'recorded') as DashboardChartSource;
  const overviewCompletedRows =
    overviewSource === 'recorded'
      ? sqlRows.filter((item) => item.state === 'POSTED' && item.years?.includes(year))
      : scoped.filter((item) => !item.sql && item.state === 'POSTED' && ['income', 'ait', 'travel'].includes(item.kind));

  const availableTransactionBeneficiaries = [...new Map(historyScoped.flatMap((item) => transactionBeneficiaries(item)).map((person) => [person.tin, person])).values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const linkedCases = (item: StoryRecordItem) => {
    if (recordedCorrections.phase !== 'ready') return [];
    const paymentIds = new Set(
      (item.sql?.receipts ?? []).flatMap((receipt) => [receipt.paymentTransactionId, receipt.id]).filter(Boolean),
    );
    return recordedCorrections.rows.filter((request) => {
      if (item.sql) {
        if (request.paymentId && paymentIds.has(request.paymentId)) return true;
        return matchLinkedCasesForTransaction([request], { paymentId: item.ref, reference: item.ref }).length > 0;
      }
      return !request.paymentId && request.originalReference === item.ref;
    });
  };
  const resolveTransactionStatus = (item: StoryRecordItem): CanonicalPaymentStatus => {
    const cases = linkedCases(item);
    if (cases.length > 0) return resolvePaymentLifecycleStatus(cases);
    if (item.state === 'REQUESTED') return 'REQUESTED_FOR_CORRECTION';
    if (item.state === 'DISPUTED') return 'REPORTED';
    return 'RECORDED';
  };
  const filtered = filterUser1HistoryRows({
    historyScoped,
    historyYear,
    dashboardHistorySource,
    dashboardHistoryService,
    dashboardHistoryCompletedOnly,
    beneficiaryFilter,
    paymentTagFilter,
    tagLoadState,
    savedTagPeople,
    kind,
    status,
    monthFilter,
    reviewFilter,
    query,
    language,
    ownerTin: activeOwnerTin,
    resolveStatus: resolveTransactionStatus,
    transactionBeneficiaries,
    payerName,
  });

  const [historyPerPage, setHistoryPerPage] = useState(10);
  const currentHistoryPage = Math.min(historyPage, Math.max(1, Math.ceil(filtered.length / historyPerPage)));
  const visibleHistoryRows = filtered.slice((currentHistoryPage - 1) * historyPerPage, currentHistoryPage * historyPerPage);
  useEffect(
    () => setHistoryPage(1),
    [historyYear, historyPerPage, query, kind, status, monthFilter, reviewFilter, paymentTagFilter, beneficiaryFilter, dashboardHistorySource, dashboardHistoryCompletedOnly, dashboardHistoryService],
  );
  const availableHistoryMonths = [...new Set(historyScoped.map((x) => x.date.slice(0, 7)))].sort();

  const renderStatusBadge = (s: StoryState) => <span className={tableStatusBadgeClass(s)}>{tr(...STORY_STATE_LABELS[s])}</span>;
  const payAgain = (item: StoryRecordItem) => {
    if (!item.sql?.reuse || !authorizedPreviewScenario) return;
    setSelected(null);
    startPaymentReuse(item.sql.reuse);
  };
  const applyForCorrection = (item: StoryRecordItem) => {
    if (!authorizedPreviewScenario || !(item.sql?.receipts.length || (!item.sql && historicalCorrectionRecords.some((x) => x.reference === item.ref)))) return;
    const fallback = document.activeElement instanceof HTMLElement && !document.activeElement.closest('.taxpay-modal__overlay') ? document.activeElement : null;
    correctionOpenerRef.current = detailOpenerRef.current?.isConnected ? detailOpenerRef.current : fallback;
    setSelected(null);
    setCorrectionTarget(item);
  };
  const canApplyCorrection = (item: StoryRecordItem) =>
    authorizedPreviewScenario && Boolean(item.sql?.receipts.length || (!item.sql && historicalCorrectionRecords.some((x) => x.reference === item.ref)));

  const transactionHeads = (item: StoryRecordItem) => {
    const values = (item.sql?.receipts ?? []).flatMap((receipt) => {
      const lines = receipt.items.length ? receipt.items : receipt.reusableAccountingLines ?? [];
      return lines.length ? lines.map((line) => line.headNameEn) : (receipt.allocationItems ?? []).map((line) => (bn ? line.paymentServiceBn : line.paymentServiceEn));
    });
    return [...new Set(values.filter(Boolean))];
  };
  const transactionParties = (item: StoryRecordItem): TransactionParty[] => {
    const passengers = (item.sql?.receipts ?? []).flatMap((receipt) => receipt.travelDetails?.passengers ?? []);
    if (passengers.length) return passengers.map((passenger) => ({ name: passenger.name, secondary: maskTransactionPassport(passenger.passportMasked, language) }));
    return transactionBeneficiaries(item).map((person) => ({ name: person.name, tin: person.tin }));
  };
  const transactionStatus = (item: StoryRecordItem) => (
    <PaymentStatusBadge status={resolveTransactionStatus(item)} language={language} />
  );
  const transactionCells = {
    head: (item: StoryRecordItem) => (
      <TransactionSummaryCell
        language={language}
        values={transactionHeads(item).length ? transactionHeads(item) : [item.title]}
        secondary={item.typeLabel ?? tr(...STORY_KIND_LABELS[item.kind])}
        reference={item.ref}
      />
    ),
    date: (item: StoryRecordItem) => {
      const years = item.kind === 'travel' ? [] : (item.years ?? [item.year]).filter((value) => value && value !== '—');
      return (
        <div className="space-y-0.5">
          {years.length > 0 && (
            <TransactionSummaryCell language={language} values={years} />
          )}
          <time dateTime={item.occurredAt ?? item.date} className="block text-sm text-taxpay-muted">
            {item.occurredAt && Number.isFinite(Date.parse(item.occurredAt)) ? formatUiDateTime(item.occurredAt, language) : formatStoryDate(item.date, bn)}
          </time>
        </div>
      );
    },
    by: (item: StoryRecordItem) => <TransactionPartyCell language={language} parties={transactionPayer(item) ? [transactionPayer(item)!] : []} />,
    for: (item: StoryRecordItem) => (
      <div data-testid="transaction-beneficiaries">
        <TransactionPartyCell language={language} parties={transactionParties(item)} emptyLabel={tr('No beneficiary linked', 'উপকারভোগীর তথ্য সংযুক্ত নেই')} />
      </div>
    ),
    status: transactionStatus,
    amount: (item: StoryRecordItem) => (
      <p className="font-semibold tabular-nums whitespace-nowrap">
        {item.sql ? `৳ ${item.amount.toLocaleString(bn ? 'bn-BD' : 'en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : formatStoryAmount(item.amount, bn)}
      </p>
    ),
  };

  const csv = () => exportUser1HistoryCsv({ filtered, historyYear, transactionBeneficiaries, payerName, resolveStatus: resolveTransactionStatus, tr });

  const activeTransactionFilterCount = countActiveTableFilters([
    historyYear,
    kind,
    monthFilter,
    status,
    beneficiaryFilter,
    paymentTagFilter,
    dashboardHistorySource,
    dashboardHistoryService,
    dashboardHistoryCompletedOnly,
    Boolean(reviewFilter),
  ]);

  const transactionList=<section className={STORY_PANEL_CLASS+' taxpayer-transaction-panel taxpay-office-register-frame'} aria-labelledby="taxpayer-transaction-heading">
    <TaxPayOfficeRegisterToolbar
      language={language}
      id="taxpayer-transaction-heading"
      testId="convay-table-toolbar"
      title={tr('Transaction history', 'লেনদেনের ইতিহাস')}
      count={filtered.length}
      total={historyScoped.length}
      countLabel={tr('records', 'রেকর্ড')}
      searchValue={query}
      onSearchChange={setQuery}
      searchLabel={tr('Search transaction reference', 'লেনদেন রেফারেন্স খুঁজুন')}
      searchPlaceholder={tr('Search reference, beneficiary, tag or head', 'রেফারেন্স, উপকারভোগী, ট্যাগ বা খাত খুঁজুন')}
      filterLabel={tr('Filter', 'ফিল্টার')}
      filtersOpen={transactionFiltersExpanded}
      onToggleFilters={() => setTransactionFiltersExpanded((open) => !open)}
      activeFilterCount={activeTransactionFilterCount}
      onDownload={csv}
      downloadLabel={tr('Download CSV', 'CSV ডাউনলোড')}
      downloadDisabled={filtered.length === 0}
      downloadTestId="taxpayer-transaction-download-btn"
    />
    <User1TransactionFilterFields
      language={language}
      open={transactionFiltersExpanded}
      assessmentYear={historyYear}
      availableYears={availableYears}
      onAssessmentYearChange={changeYear}
      kind={kind}
      onKindChange={setKind}
      monthFilter={monthFilter}
      availableHistoryMonths={availableHistoryMonths}
      onMonthChange={chooseHistoryMonth}
      status={status}
      onStatusChange={(nextStatus) => {
        setReviewFilter(null);
        setStatus(nextStatus);
      }}
      beneficiaryFilter={beneficiaryFilter}
      availableTransactionBeneficiaries={availableTransactionBeneficiaries}
      onBeneficiaryChange={setBeneficiaryFilter}
      paymentTagFilter={paymentTagFilter}
      onPaymentTagChange={setPaymentTagFilter}
      paymentTagLabel={paymentTagLabel}
    />
    <TaxPayActiveFilterChips
      language={language}
      clearLabel={tr('Clear all', 'সব ফিল্টার মুছুন')}
      onClear={() => {
        setQuery('');
        changeYear('all');
        setKind('all');
        setStatus('all');
        chooseHistoryMonth('all');
        setPaymentTagFilter('all');
        setBeneficiaryFilter('all');
        setReviewFilter(null);
        setDashboardHistorySource('all');
        setDashboardHistoryCompletedOnly(false);
        setDashboardHistoryService('all');
      }}
      filters={[
        ...(query.trim() ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + query.trim(), onRemove: () => setQuery('') }] : []),
        ...(historyYear !== 'all' ? [{ key: 'year', label: tr('Assessment year: ', 'করবর্ষ: ') + historyYear, onRemove: () => changeYear('all') }] : []),
        ...(kind !== 'all' ? [{ key: 'kind', label: tr(...STORY_KIND_LABELS[kind]), onRemove: () => setKind('all') }] : []),
        ...(monthFilter !== 'all' ? [{ key: 'month', label: monthFilter, onRemove: () => chooseHistoryMonth('all') }] : []),
        ...(status !== 'all' ? [{ key: 'status', label: canonicalPaymentStatusLabel(status, language), onRemove: () => setStatus('all') }] : []),
        ...(paymentTagFilter !== 'all' ? [{ key: 'tag', label: paymentTagLabel(paymentTagFilter), onRemove: () => setPaymentTagFilter('all') }] : []),
        ...(dashboardHistorySource !== 'all'
          ? [{ key: 'source', label: dashboardHistorySource === 'recorded' ? tr('Saved payments', 'সংরক্ষিত পেমেন্ট') : tr('Examples', 'উদাহরণ'), onRemove: () => setDashboardHistorySource('all') }]
          : []),
        ...(dashboardHistoryService !== 'all' ? [{ key: 'service', label: serviceDrilldownLabel(dashboardHistoryService, language), onRemove: () => setDashboardHistoryService('all') }] : []),
        ...(dashboardHistoryCompletedOnly ? [{ key: 'completed', label: tr('Completed only', 'শুধু সম্পন্ন'), onRemove: () => setDashboardHistoryCompletedOnly(false) }] : []),
        ...(beneficiaryFilter !== 'all'
          ? [{ key: 'beneficiary', label: tr('Beneficiary: ', 'উপকারভোগী: ') + (availableTransactionBeneficiaries.find((p) => p.tin === beneficiaryFilter)?.name ?? beneficiaryFilter), onRemove: () => setBeneficiaryFilter('all') }]
          : []),
      ]}
    />
    {tagLoadState === 'error' && (
      <p className="px-4 py-2 text-sm text-taxpay-error" role="alert">
        {tr('Saved beneficiary tags could not be loaded.', 'সংরক্ষিত উপকারভোগীর ট্যাগ লোড করা যায়নি।')}
      </p>
    )}
    {reviewFilter && (
      <div className="taxpayer-transaction-count">
        <UiButton type="button" variant="quiet" className="!min-h-10 !px-3 text-sm" onClick={() => setReviewFilter(null)}>
          {tr('Clear review filter', 'পর্যালোচনা ফিল্টার মুছুন')}
        </UiButton>
      </div>
    )}
    {filtered.length ? (
      <TaxPayTransactionGrid
        language={language}
        rows={visibleHistoryRows}
        getRowKey={(item) => item.id}
        ariaLabel={tr('Payment transactions', 'পেমেন্ট লেনদেন')}
        testId="taxpayer-transaction-table"
        mobileTestId="taxpayer-transaction-mobile-cards"
        onViewRow={item=>setSelected(item)}
        pagination={{page:currentHistoryPage,
          perPage: historyPerPage,
          total: filtered.length,
          onPageChange: setHistoryPage,
          alwaysShow: true,
          pageSizes: [10, 20, 50],
          onPerPageChange: (size) => {
            setHistoryPerPage(size);
            setHistoryPage(1);
          },
          rowsPerPageLabel: tr('Rows per page', 'প্রতি পৃষ্ঠায় সারি'),
          labels: bn
            ? { previous: 'আগের', next: 'পরের', showing: 'দেখানো হচ্ছে', of: 'মোট', records: 'রেকর্ড', page: 'পৃষ্ঠা' }
            : { previous: 'Previous', next: 'Next', showing: 'Showing', of: 'of', records: 'records', page: 'Page' },
        }}
        cells={transactionCells}
      />
    ) : (
      <>
        {sqlLoading ? (
          <TaxPayTableState>{tr('Loading payment records…', 'পেমেন্ট রেকর্ড লোড হচ্ছে…')}</TaxPayTableState>
        ) : sqlLoadError ? (
          <TaxPayTableState
            tone="error"
            description={tr('Recorded payments could not be verified.', 'সংরক্ষিত পেমেন্ট যাচাই করা যায়নি।')}
            action={<UiButton type="button" variant="outline" className="text-sm" onClick={retryRecordedPayments}>{tr('Retry', 'আবার চেষ্টা করুন')}</UiButton>}
          />
        ) : (
          <TaxPayTableState
            title={!activityRecords.length ? tr('No transactions yet.', 'এখনও কোনো লেনদেন নেই।') : tr('No matching records', 'মিল পাওয়া যায়নি')}
            description={!activityRecords.length ? tr('Completed payments will appear here.', 'সম্পন্ন পেমেন্ট এখানে দেখা যাবে।') : tr('Change the filters or select another year.', 'ফিল্টার বা করবর্ষ পরিবর্তন করুন।')}
          />
        )}
        <TaxPayTablePagination
          language={language}
          page={1}
          perPage={historyPerPage}
          total={0}
          onPageChange={setHistoryPage}
          alwaysShow
          pageSizes={[10, 20, 50]}
          onPerPageChange={(size) => {
            setHistoryPerPage(size);
            setHistoryPage(1);
          }}
          rowsPerPageLabel={tr('Rows per page', 'প্রতি পৃষ্ঠায় সারি')}
          labels={
            bn
              ? { previous: 'আগের', next: 'পরের', showing: 'দেখানো হচ্ছে', of: 'মোট', records: 'রেকর্ড', page: 'পৃষ্ঠা' }
              : { previous: 'Previous', next: 'Next', showing: 'Showing', of: 'of', records: 'records', page: 'Page' }
          }
        />
      </>
    )}
  </section>;

  const overviewRoute = route === 'taxpayer_home' || route === 'dashboard';
  const receivedView = route === 'history' && routeParams.activityView === 'received';
  const { title: pageTitle, description: pageDescription } = getUser1PageHeaderCopy(route, overviewRoute, tr);
  const header = (
    <TaxpayerPageHeading
      title={overviewRoute ? tr('Your tax overview', 'আপনার করের সারসংক্ষেপ') : pageTitle}
      description={pageDescription}
      className={`taxpayer-dashboard-header${overviewRoute ? ' taxpayer-dashboard-header--overview' : ''}`}
      actions={
        overviewRoute ? (
          <User1YearSelect
            language={language}
            route={route}
            historyYear={historyYear}
            correctionYear={correctionYear}
            year={year}
            availableYears={availableYears}
            onChangeYear={changeYear}
          />
        ) : undefined
      }
    />
  );

  const scenarioLedgerEvents: TaxAccountEvent[] = buildScenarioLedgerEvents(tr);
  const ledgerEvents: TaxAccountEvent[] = showIllustrativeRecords
    ? scenarioLedgerEvents
    : buildSqlLedgerEvents(sqlRows, bn, language, tr, resolveTransactionStatus);
  const visibleLedgerTotals = resolveVisibleLedgerTotals(ledgerYear, totals);
  const scenarioSession = authorizedPreviewScenario && !showIllustrativeRecords && !sqlLoading && !sqlLoadError ? activePreviewSession()?.paymentSessionId : null;
  const simulationLedgerOpen = Boolean(scenarioSession && simulationLedgerSession === scenarioSession);
  const simulationEvents: TaxAccountEvent[] = simulationLedgerOpen
    ? scenarioLedgerEvents.map((e) => ({
        ...e,
        simulationOnly: true as const,
        taxType: e.effectMinor !== null ? tr('Income Tax', 'আয়কর') : undefined,
        status: e.effectMinor !== null ? 'SCENARIO_POSTED' : e.status,
        source: `${tr('Fictional User1 scenario journal', 'কাল্পনিক User1 সিমুলেশন জার্নাল')} · ${e.source}`,
        paymentId: undefined,
        balanceAfterMinor: e.effectMinor !== null ? e.balanceAfterMinor : null,
      }))
    : [];

  const allDocumentRecords = activityRecords.filter((x) => x.state === 'POSTED' && (Boolean(x.sql?.receipts.length) || x.challan || x.kind === 'tds'));
  const documentNeedle = documentSearch.trim().toLocaleLowerCase();
  const documentRecords = allDocumentRecords.filter(
    (x) =>
      (documentYear === 'all' || (x.years ? x.years.includes(documentYear) : x.year === documentYear)) &&
      `${x.title} ${x.ref} ${x.challan || ''} ${tr(...STORY_KIND_LABELS[x.kind])}`.toLocaleLowerCase().includes(documentNeedle),
  );

  const allCorrectionRecords = activityRecords.filter((x) => ['PENDING', 'FAILED', 'REVERSED', 'DISPUTED', 'REQUESTED'].includes(x.state));
  const caseNeedle = caseSearch.trim().toLocaleLowerCase();
  const correctionRecords = allCorrectionRecords.filter(
    (x) =>
      (correctionYear === 'all' || (x.years ? x.years.includes(correctionYear) : x.year === correctionYear)) &&
      (caseStatus === 'all' || x.state === caseStatus) &&
      `${x.title} ${x.ref} ${x.detail} ${tr(...STORY_STATE_LABELS[x.state])}`.toLocaleLowerCase().includes(caseNeedle),
  );

  const exceptionsNode = (
    <User1ExceptionsSection
      language={language}
      showIllustrativeRecords={showIllustrativeRecords}
      allCorrectionRecords={allCorrectionRecords}
      correctionRecords={correctionRecords}
      caseSearch={caseSearch}
      onCaseSearchChange={setCaseSearch}
      caseYear={correctionYear}
      availableYears={availableYears}
      onCaseYearChange={changeYear}
      caseStatus={caseStatus}
      onCaseStatusChange={setCaseStatus}
      caseFiltersExpanded={caseFiltersExpanded}
      onToggleCaseFilters={() => setCaseFiltersExpanded((open) => !open)}
      onSelect={setSelected}
      transactionCells={transactionCells}
    />
  );

  const content =
    route === 'ledger' ? (
      <User1LedgerSection
        language={language}
        showIllustrativeRecords={showIllustrativeRecords}
        visibleLedgerTotals={visibleLedgerTotals}
        sqlLoading={sqlLoading}
        sqlLoadError={sqlLoadError}
        onRetryPayments={retryRecordedPayments}
        scenarioSession={scenarioSession}
        simulationLedgerOpen={simulationLedgerOpen}
        onSelectRecordedLedger={() => setSimulationLedgerSession(null)}
        onSelectSimulationLedger={(sessionId) => {
          setSimulationLedgerYear('all');
          setSimulationLedgerSession(sessionId);
        }}
        simulationEvents={simulationEvents}
        simulationLedgerYear={simulationLedgerYear}
        onSimulationLedgerYearChange={setSimulationLedgerYear}
        ledgerEvents={ledgerEvents}
        ledgerYear={ledgerYear}
        onRecordedYearChange={(nextYear) => (nextYear === 'all' ? setLedgerYear('all') : changeYear(nextYear))}
        onOpenPaymentReference={(reference) => {
          const record = activityRecords.find((item) => item.ref === reference);
          if (record) setSelected(record);
        }}
      />
    ) : route === 'history' ? (
      receivedView ? (
        <ReceivedPaymentNoticeRegister
          profileId={previewAccount?.id}
          language={language}
          context="activity"
          assessmentYear={historyYear}
          onAssessmentYearChange={changeYear}
          availableYears={availableYears}
        />
      ) : (
        transactionList
      )
    ) : route === 'certificates' ? (
      <User1DocumentsSection
        language={language}
        documentSearch={documentSearch}
        onDocumentSearchChange={setDocumentSearch}
        documentYear={documentYear}
        availableYears={availableYears}
        onDocumentYearChange={setDocumentYear}
        documentRecords={documentRecords}
        totalCount={allDocumentRecords.length}
        sqlLoading={sqlLoading}
        sqlLoadError={sqlLoadError}
        onRetryPayments={retryRecordedPayments}
        onSelect={setSelected}
        transactionCells={transactionCells}
        transactionHeads={transactionHeads}
      />
    ) : route === 'corrections' && authorizedPreviewScenario ? (
      <>
        {localQaScenario && routeParams?.applyForCorrection !== true && exceptionsNode}
        <CorrectionRequests historyOnly={routeParams?.applyForCorrection !== true}
          assessmentYear={correctionYear}
          onAssessmentYearChange={changeYear}
          availableYears={availableYears}
          historicalRecords={historicalCorrectionRecords}
          recordedReceipts={sqlRows.flatMap((row) => row.sql?.receipts ?? [])}
          preferredReference={typeof routeParams.originalReference === 'string' ? routeParams.originalReference : ''}
        />
      </>
    ) : route === 'corrections' ? (
      exceptionsNode
    ) : route === 'journey' ? (
      <User1JourneySection
        language={language}
        activityRecords={activityRecords}
        sqlLoading={sqlLoading}
        sqlLoadError={sqlLoadError}
        onRetryPayments={retryRecordedPayments}
        onSelect={setSelected}
        onNavigate={(r) => navigate(r)}
        compareNewestFirst={compareActivityNewestFirst}
      />
    ) : route === 'account_profile' ? (
      <User1TaxpayerProfile language={language} />
    ) : route === 'account_notifications' ? (
      <User1NotificationsSection
        language={language}
        scoped={scoped}
        authorizedPreviewScenario={authorizedPreviewScenario}
        renderStatusBadge={renderStatusBadge}
        onSelect={setSelected}
      />
    ) : (
      <User1OverviewSection
        language={language}
        year={year}
        overviewSource={overviewSource}
        overviewCompletedRows={overviewCompletedRows}
        dashboardChartRecords={dashboardChartRecords}
        savedTagPeople={savedTagPeople}
        scoped={scoped}
        sqlLoading={sqlLoading}
        sqlLoadError={sqlLoadError}
        localQaScenario={localQaScenario}
        authorizedPreviewScenario={authorizedPreviewScenario}
        recordedCorrections={recordedCorrections}
        previewAccountId={previewAccount?.id}
        ownerTin={activeOwnerTin}
        savedDraftCount={savedDraftCount}
        onSavedDraftCountChange={setSavedDraftCount}
        draftHelpVisible={draftHelpVisible}
        onToggleDraftHelp={() => setDraftHelpVisible((visible) => !visible)}
        followupTab={followupTab}
        onSelectFollowupTab={setFollowupTab}
        onResumePaymentDraft={onResumePaymentDraft}
        onOpenAllTaxPayments={() => openAllTaxPayments()}
        onSelectOverviewSource={(source) => setOverviewSourceChoice({ year, source })}
        onNavigate={(r, params) => navigate(r, params)}
        onSelectRecord={setSelected}
        onPayAgain={payAgain}
        renderStatusBadge={renderStatusBadge}
        compareNewestFirst={compareActivityNewestFirst}
      />
    );

  return (
    <TaxpayerPageShell
      data-testid="user1-synthetic-workspace"
      data-payment-source-state={sqlLoadError ? 'error' : sqlLoading ? 'loading' : 'ready'}
      data-taxpay-register-page={['history', 'ledger', 'certificates', 'corrections', 'journey', 'account_notifications'].includes(route) ? 'true' : undefined}
      data-dashboard-view={overviewRoute ? 'true' : undefined}
      className={`taxpayer-workspace mx-auto max-w-7xl space-y-4 pb-12 ${bn ? 'font-bengali' : ''}`}
    >
      {overviewRoute && (
        <section aria-label={tr('Welcome', 'স্বাগতম')} className="space-y-1 px-1">
          <p className="text-sm text-taxpay-muted">{greeting.salutation}</p>
          <p className="text-lg font-semibold text-taxpay-text">{greeting.welcome}</p>
        </section>
      )}
      {header}
      {activityTabs && <TaxpayerActivityTabs />}
      {content}
      {route === 'history' && !receivedView && authorizedPreviewScenario && <LegacyPaymentRecovery language={language} />}
      {selected && (
        <User1TransactionDetailModal
          language={language}
          selected={selected}
          currentStatus={resolveTransactionStatus(selected)}
          statusHistory={buildPaymentStatusHistory(
            {
              paymentRecordedAt: selected.occurredAt ?? `${selected.date}T00:00:00Z`,
              paymentReference: selected.ref,
              cases: linkedCases(selected),
            },
            language,
          )}
          onClose={() => setSelected(null)}
          canApplyCorrection={canApplyCorrection}
          onApplyForCorrection={applyForCorrection}
          onPayAgain={payAgain}
          beneficiaryCount={transactionBeneficiaries(selected).length}
          beneficiaryProfileLinks={
            authorizedPreviewScenario
              ? transactionBeneficiaries(selected)
                  .filter((person) => person.saved && Boolean(person.tin))
                  .map((person) => ({ name: person.name, tin: person.tin }))
              : []
          }
          onOpenBeneficiaryProfile={
            authorizedPreviewScenario
              ? (tin) => {
                  setSelected(null);
                  navigate('beneficiaries', { openBeneficiaryTin: tin, returnTo: 'history' });
                }
              : undefined
          }
          renderBeneficiaries={(item) => (
            <User1TransactionBeneficiaryCell
              language={language}
              recipients={transactionBeneficiaries(item)}
              compact={false}
              canOpenBeneficiaryProfile={authorizedPreviewScenario}
              onOpenBeneficiary={(tin) => navigate('beneficiaries', { openBeneficiaryTin: tin, returnTo: 'history' })}
              onShowAll={() => setSelected(item)}
            />
          )}
        />
      )}
      {correctionTarget && canApplyCorrection(correctionTarget) ? (
        <TaxPayModal
          title={tr('Request payment correction', 'পরিশোধ সংশোধনের আবেদন')}
          onClose={closeCorrectionModal}
          closeIconLabel={tr('Close correction form', 'সংশোধনের ফরম বন্ধ করুন')}
          footer={<></>} className="taxpayer-correction-modal"
        >
          <CorrectionRequests
            embedded
            onCancel={closeCorrectionModal}
            onViewRequests={() => {
              setCorrectionTarget(null);
              correctionOpenerRef.current = null;
              setCorrectionYear('all');
              navigate('corrections');
            }}
            recordedReceipts={correctionTarget.sql?.receipts ?? []}
            historicalRecords={correctionTarget.sql ? [] : historicalCorrectionRecords}
            preferredReference={correctionTarget.sql?.receipts[0]?.challanNo ?? correctionTarget.ref}
          />
        </TaxPayModal>
      ) : null}
    </TaxpayerPageShell>
  );
};

import { ReceivedPaymentNoticeRegister } from './ReceivedPaymentNoticeRegister';
import { usePreviewCorrectionRegister, previewCorrectionStatus } from '../../services/previewCorrections';
import {
  TaxPayCompactCellList,
  TaxPayActiveFilterChips,
  TaxPayOfficeRegisterToolbar,
  TaxPayOfficeRegisterFilters,
  TaxPayTablePagination,
  TaxPayTableState,
} from '../ui/TaxPayDataTable';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TaxPayTransactionGrid, TransactionSummaryCell, TransactionPartyCell, type TransactionParty } from '../ui/TaxPayTransactionGrid';
import { tableStatusBadgeClass } from '../../services/tableStatusGroup';
import { maskTransactionPassport } from '../../services/transactionTableSummary';
import '../../styles/taxpay-dashboard-bento.css';
import { Download } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { TaxPayModal } from '../ui/TaxPayModal';
import { matchesDashboardChartDrilldown, type DashboardChartSource, type DashboardChartService } from './dashboardBentoAnalytics';
import type { PaymentFormDraft } from '../../services/accountPaymentFormDrafts';
import { LegacyPaymentRecovery } from './PaymentHistory';
import { getDetailedStorySessionPayments, type OwnedStoryPayment } from '../../services/story1AccountPaymentHistory';
import { makeConfirmedReceipt } from '../../services/confirmedPaymentCertificate';
import { reuseRecordedPayment, reuseLegacySingleHeadPayment, type PaymentReuse } from '../../services/paymentReuse';
import { CorrectionRequests } from './CorrectionRequests';
import type { ChallanReceipt } from '../../types/tax';
import { activePreviewSession } from '../../services/previewAccountSession';
import { DEMO_USERS } from '../../data/demoUsers';
import { formatUiDateTime } from '../../utils/timeFormat';
import { User1TaxpayerProfile } from './User1TaxpayerProfile';
import { loadBeneficiaries, type Beneficiary } from '../../services/beneficiaries';
import { activityPaymentBeneficiaries } from '../../services/activityPaymentBeneficiaries';
import { activityPaymentPayer } from '../../services/activityPaymentPayer';
import { PAYMENT_TAG_GROUPS, paymentTagGroupLabels, paymentTagGroupForTin, type PaymentTagGroup } from '../../services/beneficiaryPaymentTags';
import { TaxpayerActivityTabs, TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import { taxpayerGreeting } from '../../services/taxpayerGreeting';
import { initialActivityYear, compareActivityNewestFirst, selectActivitySource, allowLocalActivityExamples } from '../../services/activityYearScope';
import { type TaxAccountEvent } from './EventBasedTaxLedger';
import { taxTypeFromExplicitServiceLabel } from '../../services/ledgerRecordedTaxType';
import { normalizeDrilldownYear } from '../../utils/dashboardHistoryDrilldown';
import {
  STORY_ACTION_CLASS,
  STORY_EVENTS,
  STORY_KIND_LABELS,
  STORY_PANEL_CLASS,
  STORY_STATE_LABELS,
  STORY_TAX_YEARS,
  formatStoryAmount,
  formatStoryDate,
  normalizeStoryAY,
  storyYearSummary,
  type StoryKind,
  type StoryRecordItem,
  type StoryState,
} from './user1-demo/storyFixture';
import { User1JourneySection, User1NotificationsSection, User1SettingsSection } from './user1-demo/User1JourneyAndPrefs';
import { User1DocumentsSection, User1ExceptionsSection } from './user1-demo/User1DocumentsAndExceptions';
import { User1OverviewSection } from './user1-demo/User1OverviewSection';
import { User1LedgerSection, User1TransactionDetailModal } from './user1-demo/User1LedgerAndModals';

export { user1DemoRoutes } from '../../config/user1DemoRoutes';

export const User1DemoExperience: React.FC<{
  route: string;
  activityTabs?: boolean;
  onResumePaymentDraft?: (draft: PaymentFormDraft) => void;
}> = ({ route, activityTabs = false, onResumePaymentDraft }) => {
  const { navigate, language, setLanguage, routeParams, openAllTaxPayments, previewAccount, startPaymentReuse } = useTaxState();
  const bn = language === 'bn';
  const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const localQaScenario = localHost && new URLSearchParams(window.location.search).get('qaScenario') === '1';
  const authorizedPreviewScenario = previewAccount?.id === 'user1' && activePreviewSession()?.profileId === 'user1';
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
    authorizedPreviewScenario ? 'user1' : null,
    authorizedPreviewScenario && !localQaScenario && ['taxpayer_home', 'dashboard', 'history'].includes(route),
  );
  const greeting = taxpayerGreeting(language, new Date().getHours(), bn ? DEMO_USERS.user1.nameBn : DEMO_USERS.user1.nameEn, true);
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

  const [savedTagPeople, setSavedTagPeople] = useState<Beneficiary[]>([]);
  const [tagLoadState, setTagLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [paymentTagFilter, setPaymentTagFilter] = useState<'all' | PaymentTagGroup | 'own'>('all');
  const [beneficiaryFilter, setBeneficiaryFilter] = useState('all');
  const [transactionFiltersExpanded, setTransactionFiltersExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    if (activePreviewSession()?.profileId !== 'user1') {
      setSavedTagPeople([]);
      setTagLoadState('ready');
      return () => {
        active = false;
      };
    }
    if (route !== 'taxpayer_home' && route !== 'dashboard' && route !== 'history') {
      setSavedTagPeople([]);
      setTagLoadState('ready');
      return () => {
        active = false;
      };
    }
    setTagLoadState('loading');
    void loadBeneficiaries(null)
      .then((result) => {
        if (active) {
          setSavedTagPeople(result.people);
          setTagLoadState('ready');
        }
      })
      .catch(() => {
        if (active) {
          setSavedTagPeople([]);
          setTagLoadState('error');
        }
      });
    return () => {
      active = false;
    };
  }, [route]);

  const transactionBeneficiaries = (item: StoryRecordItem) => activityPaymentBeneficiaries(item, savedTagPeople, language);
  const transactionPayer = (item: StoryRecordItem) =>
    activityPaymentPayer(item, item.kind === 'income' ? { name: bn ? DEMO_USERS.user1.nameBn : DEMO_USERS.user1.nameEn, tin: DEMO_USERS.user1.tin } : null);
  const payerName = (item: StoryRecordItem) => transactionPayer(item)?.name ?? tr('Not recorded', 'তথ্য নেই');
  const matchesTransactionTag = (item: StoryRecordItem, group: PaymentTagGroup | 'own') => {
    const recipients = transactionBeneficiaries(item);
    if (group === 'own') return recipients.some((person) => person.tin === DEMO_USERS.user1.tin);
    return recipients.length ? recipients.some((person) => paymentTagGroupForTin(person.tin, savedTagPeople) === group) : group === 'unassigned';
  };

  const transactionBeneficiaryCell = (item: StoryRecordItem, compact = false) => {
    const recipients = transactionBeneficiaries(item);
    const renderPerson = (person: (typeof recipients)[number]) => (
      <div className="min-w-0 break-words">
        {person.saved && previewAccount?.id === 'user1' && activePreviewSession()?.profileId === 'user1' ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              navigate('beneficiaries', { openBeneficiaryTin: person.tin, returnTo: 'history' });
            }}
            className={`${compact ? 'taxpay-recipient-inline-link min-h-9 ' : 'min-h-9 '}text-left font-semibold text-taxpay-primary underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary`}
            aria-label={tr('Open beneficiary profile for ', 'উপকারভোগীর প্রোফাইল খুলুন: ') + person.name}
          >
            {person.name}
          </button>
        ) : (
          <span className="font-medium text-taxpay-text">{person.name}</span>
        )}
        {!compact && <span className="ml-2 text-sm text-taxpay-muted">· {person.tag ?? tr('Tag not saved', 'ট্যাগ সংরক্ষিত নেই')}</span>}
        {!compact && (
          <p className="break-all text-sm text-taxpay-muted">
            {person.tin}
            {person.amountMinor !== null && (
              <span>
                {' '}
                · {tr('Allocated', 'বরাদ্দ')}: ৳ {(person.amountMinor / 100).toLocaleString(bn ? 'bn-BD' : 'en-BD')}
              </span>
            )}
          </p>
        )}
        {!compact && person.heads.length > 0 && (
          <p className="text-sm text-taxpay-muted">
            {person.heads.join(', ')}
            {person.assessmentYears.length > 0 ? ` · ${person.assessmentYears.join(', ')}` : ''}
          </p>
        )}
      </div>
    );
    return (
      <div
        className={compact ? 'taxpayer-transaction-beneficiaries--compact' : 'mt-2 space-y-1 border-t border-taxpay-border pt-2 text-sm'}
        data-testid="transaction-beneficiaries"
        aria-label={tr('Paid for', 'যার কর পরিশোধ করা হয়েছে')}
      >
        {!recipients.length ? (
          <p className="text-sm text-taxpay-muted">{tr('No beneficiary linked', 'উপকারভোগীর তথ্য সংযুক্ত নেই')}</p>
        ) : compact ? (
          <TaxPayCompactCellList
            items={recipients}
            getKey={(person) => person.tin}
            renderItem={renderPerson}
            moreLabel={(hidden, total) => tr(`+${hidden} more · View all ${total}`, `আরও ${hidden} জন · মোট ${total} জন দেখুন`)}
            onShowAll={() => setSelected(item)}
          />
        ) : (
          recipients.map((person) => <React.Fragment key={person.tin}>{renderPerson(person)}</React.Fragment>)
        )}
      </div>
    );
  };

  const paymentTagLabel = (group: PaymentTagGroup | 'own') => (group === 'own' ? tr('My tax', 'নিজের কর') : paymentTagGroupLabels[group][language]);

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
  }, [route, routeParams?.correctionRequestId]);

  const [overviewSourceChoice, setOverviewSourceChoice] = useState<{ year: string; source: DashboardChartSource } | null>(null);
  const [simulationLedgerSession, setSimulationLedgerSession] = useState<string | null>(null);
  const [simulationLedgerYear, setSimulationLedgerYear] = useState('all');
  const [ledgerYear, setLedgerYear] = useState<string>(() =>
    showIllustrativeRecords || /^20\d{2}-20\d{2}$/.test(new URLSearchParams(window.location.search).get('scenarioYear') ?? '') ? year : 'all',
  );
  const [documentSearch, setDocumentSearch] = useState('');
  const [caseFiltersExpanded, setCaseFiltersExpanded] = useState(false);
  const [caseSearch, setCaseSearch] = useState('');
  const [caseStatus, setCaseStatus] = useState<StoryState | 'all'>('all');
  const [savedDraftCount, setSavedDraftCount] = useState<number | null>(null);
  const [draftHelpVisible, setDraftHelpVisible] = useState(false);
  const [followupTab, setFollowupTab] = useState<'drafts' | 'requests'>('requests');
  const [kind, setKind] = useState<StoryKind | 'all'>('all');
  const [status, setStatus] = useState<StoryState | 'all'>('all');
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

  const [sqlPayments, setSqlPayments] = useState<OwnedStoryPayment[]>([]);
  const [sqlLoadError, setSqlLoadError] = useState(false);
  const [sqlLoading, setSqlLoading] = useState(authorizedPreviewScenario);
  const retryRecordedPayments = () => window.dispatchEvent(new Event('taxpay:story-payments-recovered'));

  useEffect(() => {
    if (
      !['history', 'taxpayer_home', 'dashboard', 'corrections', 'certificates', 'journey', 'ledger'].includes(route) ||
      previewAccount?.id !== 'user1' ||
      activePreviewSession()?.profileId !== 'user1'
    ) {
      setSqlPayments([]);
      setSqlLoadError(false);
      setSqlLoading(false);
      return;
    }
    let active = true;
    let revision = 0;
    const session = activePreviewSession();
    setSqlLoading(true);
    const load = () => {
      const current = ++revision;
      const isCurrent = () =>
        active &&
        current === revision &&
        activePreviewSession()?.paymentSessionId === session?.paymentSessionId &&
        activePreviewSession()?.capability === session?.capability;
      void getDetailedStorySessionPayments()
        .then((payments) => {
          if (isCurrent()) {
            setSqlPayments(payments);
            setSqlLoadError(false);
            setSqlLoading(false);
          }
        })
        .catch(() => {
          if (isCurrent()) {
            setSqlPayments([]);
            setSqlLoadError(true);
            setSqlLoading(false);
          }
        });
    };
    load();
    const refresh = () => {
      setHistoryPage(1);
      setSqlLoading(true);
      load();
    };
    window.addEventListener('taxpay:story-payments-recovered', refresh);
    window.addEventListener('taxpay:received-notices-changed', refresh);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      window.removeEventListener('taxpay:story-payments-recovered', refresh);
      window.removeEventListener('taxpay:received-notices-changed', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [route, previewAccount?.id]);

  const sqlRows = useMemo<StoryRecordItem[]>(() => {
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
        const rowKind: StoryKind = first.service === 'TRAVEL_TAX' ? 'travel' : first.service === 'SOURCE_TAX_DEPOSIT' ? 'tds' : 'income';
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
  }, [sqlPayments]);

  const availableYears = useMemo(
    () =>
      [...new Set(['2026-2027', ...STORY_TAX_YEARS.map((item) => item.year), ...sqlRows.flatMap((row) => row.years ?? []).filter((value) => /^20\d{2}-20\d{2}$/.test(value))])].sort((a, b) =>
        b.localeCompare(a),
      ),
    [sqlRows],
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
  const activityRecords = useMemo(() => selectActivitySource(sqlRows, STORY_EVENTS, showIllustrativeRecords), [sqlRows, showIllustrativeRecords]);
  const scoped = useMemo(() => activityRecords.filter((x) => (x.years ? x.years.includes(year) : x.year === year)), [activityRecords, year]);
  const historyScoped = useMemo(
    () => (historyYear === 'all' ? activityRecords : activityRecords.filter((row) => (row.years ? row.years.includes(historyYear) : row.year === historyYear))),
    [historyYear, activityRecords],
  );
  const dashboardChartRecords = activityRecords;
  const overviewSource = (localQaScenario
    ? overviewSourceChoice?.year === year
      ? overviewSourceChoice.source
      : 'recorded'
    : 'recorded') as DashboardChartSource;
  const overviewCompletedRows =
    overviewSource === 'recorded'
      ? sqlRows.filter((item) => item.state === 'POSTED' && item.years?.includes(year))
      : scoped.filter((item) => !item.sql && item.state === 'POSTED' && ['income', 'ait', 'travel'].includes(item.kind));

  const availableTransactionBeneficiaries = [...new Map(historyScoped.flatMap((item) => transactionBeneficiaries(item)).map((person) => [person.tin, person])).values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const filtered = historyScoped
    .filter((x) => {
      const people = transactionBeneficiaries(x);
      const needsAllocationMatch =
        dashboardHistoryService !== 'all' || (dashboardHistorySource !== 'all' && (beneficiaryFilter !== 'all' || paymentTagFilter !== 'all'));
      const allocationMatch =
        !needsAllocationMatch ||
        (historyYear === 'all' ? (x.years ?? [x.year]) : [historyYear]).some((ay) =>
          matchesDashboardChartDrilldown(
            x,
            ay,
            x.sql ? 'recorded' : 'example',
            savedTagPeople,
            DEMO_USERS.user1.tin,
            dashboardHistoryService,
            beneficiaryFilter === 'all' ? undefined : beneficiaryFilter,
            paymentTagFilter === 'all' ? undefined : paymentTagFilter,
          ),
        );
      const searchFields = [x.ref, x.title, x.challan || '', x.detail, x.typeLabel || '', payerName(x), ...people.flatMap((p) => [p.name, p.tin, p.tag || '', ...p.heads, ...p.assessmentYears])];
      return (
        (dashboardHistorySource === 'all' || (dashboardHistorySource === 'recorded') === Boolean(x.sql)) &&
        allocationMatch &&
        (!dashboardHistoryCompletedOnly || (x.state === 'POSTED' && (Boolean(x.sql) || ['income', 'ait', 'travel'].includes(x.kind)))) &&
        (kind === 'all' || kind === x.kind) &&
        (status === 'all' || status === x.state) &&
        (monthFilter === 'all' || x.date.startsWith(monthFilter)) &&
        (!reviewFilter || reviewFilter.includes(x.state)) &&
        (beneficiaryFilter === 'all' || people.some((person) => person.tin === beneficiaryFilter)) &&
        (paymentTagFilter === 'all' || (tagLoadState === 'ready' && matchesTransactionTag(x, paymentTagFilter))) &&
        searchFields.join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
      );
    })
    .sort(compareActivityNewestFirst);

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
    if (!item.sql?.reuse || previewAccount?.id !== 'user1' || activePreviewSession()?.profileId !== 'user1') return;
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
  const linkedCorrections = (item: StoryRecordItem) => {
    if (recordedCorrections.phase !== 'ready') return [];
    const ids = new Set((item.sql?.receipts ?? []).flatMap((receipt) => [receipt.paymentTransactionId, receipt.id]).filter(Boolean));
    return recordedCorrections.rows.filter(
      (request) => request.caseKind !== 'UNSOLICITED_PAYMENT_REPORT' && (item.sql ? Boolean(request.paymentId) && ids.has(request.paymentId!) : !request.paymentId && request.originalReference === item.ref),
    );
  };
  const transactionStatus = (item: StoryRecordItem) => {
    const requests = linkedCorrections(item);
    const open = requests.find((request) => !['APPROVED', 'REJECTED', 'APPROVER_CLOSED'].includes(request.reviewState ?? ''));
    return (
      <div className="space-y-1">
        {open ? <span className={tableStatusBadgeClass('PENDING')}>{tr('Requested for correction', 'সংশোধনের অনুরোধ করা হয়েছে')}</span> : renderStatusBadge(item.state)}
        {open && (
          <p className="text-sm text-taxpay-muted">
            {previewCorrectionStatus(open, language)} · {tr(...STORY_STATE_LABELS[item.state])}
          </p>
        )}
        {!open && requests.length > 0 && <p className="text-sm text-taxpay-muted">{previewCorrectionStatus(requests[0], language)}</p>}
      </div>
    );
  };
  const transactionCells = {
    head: (item: StoryRecordItem) => (
      <TransactionSummaryCell
        language={language}
        values={transactionHeads(item).length ? transactionHeads(item) : [item.title]}
        secondary={item.typeLabel ?? tr(...STORY_KIND_LABELS[item.kind])}
        reference={item.ref}
      />
    ),
    date: (item: StoryRecordItem) => (
      <div className="space-y-1">
        <time dateTime={item.occurredAt ?? item.date} className="block font-normal">
          {item.occurredAt && Number.isFinite(Date.parse(item.occurredAt)) ? formatUiDateTime(item.occurredAt, language) : formatStoryDate(item.date, bn)}
        </time>
        <TransactionSummaryCell language={language} values={item.kind === 'travel' ? [] : (item.years ?? [item.year]).filter((value) => value !== '—')} />
      </div>
    ),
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

  const csv = () => {
    const clean = (v: string | number) => {
      let s = String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [
      ['Record source', 'Reference', 'Assessment year', 'Kind', 'Amount ৳', 'Status', 'Event date', 'Challan sample', 'Paid by', 'Paid for', 'Beneficiary TINs', 'Beneficiary tags', 'Tax heads'],
      ...filtered.map((x) => {
        const recipients = transactionBeneficiaries(x);
        return [
          x.sql ? 'SQL-RECORDED SIMULATION' : 'NOT GOVERNMENT DATA',
          x.ref,
          x.year,
          x.kind,
          x.amount,
          x.state,
          x.date,
          x.challan || '',
          payerName(x),
          recipients.map((p) => p.name).join('; '),
          recipients.map((p) => p.tin).join('; '),
          recipients.map((p) => p.tag || tr('Not saved', 'সংরক্ষিত নেই')).join('; '),
          recipients.flatMap((p) => p.heads).join('; '),
        ];
      }),
    ]
      .map((x) => x.map(clean).join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${lines}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Sohojkor_user1_SYNTHETIC_${historyYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const years = (
    <label className="flex flex-col gap-1 text-sm font-medium text-taxpay-muted">
      {tr('Assessment year', 'করবর্ষ')}
      <select
        aria-label={tr('Assessment year', 'করবর্ষ')}
        className="min-h-11 rounded-lg border border-taxpay-border bg-white px-3 text-sm text-taxpay-text"
        value={route === 'history' ? historyYear : route === 'corrections' ? correctionYear : year}
        onChange={(e) => changeYear(e.target.value)}
      >
        {(route === 'history'
          ? ['all', ...availableYears]
          : route === 'corrections'
            ? ['all', ...new Set([...availableYears, ...STORY_TAX_YEARS.map((x) => x.year)])]
            : ['taxpayer_home', 'dashboard'].includes(route)
              ? availableYears
              : STORY_TAX_YEARS.map((x) => x.year)
        ).map((value) => (
          <option key={value} value={value}>
            {value === 'all' ? tr('All years', 'সব করবর্ষ') : value === '—' ? tr('Unknown assessment year', 'অজ্ঞাত করবর্ষ') : value}
          </option>
        ))}
      </select>
    </label>
  );

  const transactionList=<section className={STORY_PANEL_CLASS+' taxpayer-transaction-panel taxpay-office-register-frame'} aria-labelledby="taxpayer-transaction-heading">
    <TaxPayOfficeRegisterToolbar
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
      actions={
        <button type="button" onClick={csv} className={`${STORY_ACTION_CLASS} taxpayer-convay-table-toolbar__export`}>
          <Download size={16} />
          {tr('Export CSV', 'CSV রপ্তানি')}
        </button>
      }
    />
    <TaxPayOfficeRegisterFilters open={transactionFiltersExpanded} className="taxpayer-transaction-filters taxpayer-convay-table-filters" testId="convay-table-filters">
      <label className="taxpayer-transaction-filter">
        <span>{tr('Payment type', 'পেমেন্টের ধরন')}</span>
        <select aria-label={tr('Transaction category', 'লেনদেনের ধরন')} value={kind} onChange={(e) => setKind(e.target.value as StoryKind | 'all')}>
          <option value="all">{tr('All types', 'সব ধরন')}</option>
          {(Object.keys(STORY_KIND_LABELS) as StoryKind[]).map((k) => (
            <option key={k} value={k}>
              {tr(...STORY_KIND_LABELS[k])}
            </option>
          ))}
        </select>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('Calendar month', 'ক্যালেন্ডার মাস')}</span>
        <select
          aria-label={tr('Transaction month', 'লেনদেনের মাস')}
          value={availableHistoryMonths.includes(monthFilter) ? monthFilter : 'all'}
          onChange={(e) => chooseHistoryMonth(e.target.value)}
        >
          <option value="all">{tr('All months', 'সব মাস')}</option>
          {availableHistoryMonths.map((month) => (
            <option key={month} value={month}>
              {new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))}
            </option>
          ))}
        </select>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('Status', 'অবস্থা')}</span>
        <select
          aria-label={tr('Transaction status', 'লেনদেনের অবস্থা')}
          value={status}
          onChange={(e) => {
            setReviewFilter(null);
            setStatus(e.target.value as StoryState | 'all');
          }}
        >
          <option value="all">{tr('All statuses', 'সব অবস্থা')}</option>
          {(Object.keys(STORY_STATE_LABELS) as StoryState[]).map((s) => (
            <option key={s} value={s}>
              {tr(...STORY_STATE_LABELS[s])}
            </option>
          ))}
        </select>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('Beneficiary', 'উপকারভোগী')}</span>
        <select aria-label={tr('Filter transactions by beneficiary', 'উপকারভোগী অনুযায়ী লেনদেন ফিল্টার')} value={beneficiaryFilter} onChange={(event) => setBeneficiaryFilter(event.target.value)}>
          <option value="all">{tr('All beneficiaries', 'সব উপকারভোগী')}</option>
          {availableTransactionBeneficiaries.map((person) => (
            <option key={person.tin} value={person.tin}>
              {person.name} · {person.tin}
            </option>
          ))}
        </select>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('Beneficiary tag', 'উপকারভোগীর ট্যাগ')}</span>
        <select
          aria-label={tr('Filter transactions by beneficiary tag', 'উপকারভোগীর ট্যাগ দিয়ে লেনদেন ফিল্টার')}
          value={paymentTagFilter}
          onChange={(event) => setPaymentTagFilter(event.target.value as 'all' | PaymentTagGroup | 'own')}
        >
          <option value="all">{tr('All tags', 'সব ট্যাগ')}</option>
          <option value="own">{paymentTagLabel('own')}</option>
          {PAYMENT_TAG_GROUPS.map((group) => (
            <option key={group} value={group}>
              {paymentTagLabel(group)}
            </option>
          ))}
        </select>
      </label>
    </TaxPayOfficeRegisterFilters>
    <TaxPayActiveFilterChips
      language={language}
      clearLabel={tr('Clear all', 'সব ফিল্টার মুছুন')}
      onClear={() => {
        setQuery('');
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
        ...(kind !== 'all' ? [{ key: 'kind', label: tr(...STORY_KIND_LABELS[kind]), onRemove: () => setKind('all') }] : []),
        ...(monthFilter !== 'all' ? [{ key: 'month', label: monthFilter, onRemove: () => chooseHistoryMonth('all') }] : []),
        ...(status !== 'all' ? [{ key: 'status', label: tr(...STORY_STATE_LABELS[status]), onRemove: () => setStatus('all') }] : []),
        ...(paymentTagFilter !== 'all' ? [{ key: 'tag', label: paymentTagLabel(paymentTagFilter), onRemove: () => setPaymentTagFilter('all') }] : []),
        ...(dashboardHistorySource !== 'all'
          ? [{ key: 'source', label: dashboardHistorySource === 'recorded' ? tr('Saved payments', 'সংরক্ষিত পেমেন্ট') : tr('Examples', 'উদাহরণ'), onRemove: () => setDashboardHistorySource('all') }]
          : []),
        ...(dashboardHistoryService !== 'all' ? [{ key: 'service', label: tr('Service: ', 'সেবা: ') + dashboardHistoryService, onRemove: () => setDashboardHistoryService('all') }] : []),
        ...(dashboardHistoryCompletedOnly ? [{ key: 'completed', label: tr('Completed only', 'শুধু সম্পন্ন'), onRemove: () => setDashboardHistoryCompletedOnly(false) }] : []),
        ...(beneficiaryFilter !== 'all'
          ? [
              {
                key: 'beneficiary',
                label: tr('Beneficiary: ', 'উপকারভোগী: ') + (availableTransactionBeneficiaries.find((p) => p.tin === beneficiaryFilter)?.name ?? beneficiaryFilter),
                onRemove: () => setBeneficiaryFilter('all'),
              },
            ]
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
        <button
          type="button"
          className="min-h-10 rounded-lg px-3 text-sm font-medium text-taxpay-primary hover:bg-taxpay-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary"
          onClick={() => setReviewFilter(null)}
        >
          {tr('Clear review filter', 'পর্যালোচনা ফিল্টার মুছুন')}
        </button>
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
            action={
              <button type="button" className={STORY_ACTION_CLASS} onClick={retryRecordedPayments}>
                {tr('Retry', 'আবার চেষ্টা করুন')}
              </button>
            }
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
  const pageTitle =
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
  const pageDescription = overviewRoute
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

  const header = (
    <TaxpayerPageHeading
      title={overviewRoute ? tr('Your tax overview', 'আপনার করের সারসংক্ষেপ') : pageTitle}
      description={pageDescription}
      className={`taxpayer-dashboard-header${overviewRoute ? ' taxpayer-dashboard-header--overview' : ''}`}
      actions={!['account_profile', 'account_settings', 'ledger', 'journey'].includes(route) ? years : undefined}
    />
  );

  const scenarioLedgerEvents: TaxAccountEvent[] = STORY_TAX_YEARS.flatMap((assessment) => {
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

  const ledgerEvents: TaxAccountEvent[] = showIllustrativeRecords
    ? scenarioLedgerEvents
    : sqlRows.flatMap((row) => {
        const rowReceipts = row.sql?.receipts ?? [];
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
          status: tr('Recorded', 'রেকর্ড হয়েছে'),
          reason: row.detail,
        }));
      });

  const visibleLedgerTotals =
    ledgerYear === 'all'
      ? STORY_TAX_YEARS.map((y) => storyYearSummary(y.year)!).reduce(
          (sum, item) => ({
            liability: sum.liability + item.liability,
            applied: sum.applied + item.applied,
            outstanding: sum.outstanding + item.outstanding,
          }),
          { liability: 0, applied: 0, outstanding: 0 },
        )
      : storyYearSummary(ledgerYear) || totals;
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

  const allDocumentRecords = scoped.filter((x) => x.state === 'POSTED' && (Boolean(x.sql?.receipts.length) || x.challan || x.kind === 'tds'));
  const documentNeedle = documentSearch.trim().toLocaleLowerCase();
  const documentRecords = allDocumentRecords.filter((x) =>
    `${x.title} ${x.ref} ${x.challan || ''} ${tr(...STORY_KIND_LABELS[x.kind])}`.toLocaleLowerCase().includes(documentNeedle),
  );

  const allCorrectionRecords = scoped.filter((x) => ['PENDING', 'FAILED', 'REVERSED', 'DISPUTED', 'REQUESTED'].includes(x.state));
  const caseNeedle = caseSearch.trim().toLocaleLowerCase();
  const correctionRecords = allCorrectionRecords.filter(
    (x) =>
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
      caseStatus={caseStatus}
      onCaseStatusChange={setCaseStatus}
      caseFiltersExpanded={caseFiltersExpanded}
      onToggleCaseFilters={() => setCaseFiltersExpanded((open) => !open)}
      onSelect={setSelected}
      transactionCells={transactionCells}
    />
  );

  const receivedView = route === 'history' && routeParams.activityView === 'received';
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
        <ReceivedPaymentNoticeRegister profileId={previewAccount?.id} language={language} context="activity" assessmentYear={historyYear} />
      ) : (
        transactionList
      )
    ) : route === 'certificates' ? (
      <User1DocumentsSection
        language={language}
        documentSearch={documentSearch}
        onDocumentSearchChange={setDocumentSearch}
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
    ) : route === 'account_settings' ? (
      <User1SettingsSection language={language} onSetLanguage={setLanguage} onNavigateProfile={() => navigate('account_profile')} />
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
      data-taxpay-register-page={['history', 'ledger', 'certificates', 'corrections'].includes(route) ? 'true' : undefined}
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
      {route === 'history' && !receivedView && activePreviewSession()?.profileId === 'user1' && <LegacyPaymentRecovery language={language} />}
      {selected && (
        <User1TransactionDetailModal
          language={language}
          selected={selected}
          onClose={() => setSelected(null)}
          canApplyCorrection={canApplyCorrection}
          onApplyForCorrection={applyForCorrection}
          onPayAgain={payAgain}
          beneficiaryCount={transactionBeneficiaries(selected).length}
          renderBeneficiaries={(item) => transactionBeneficiaryCell(item, false)}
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

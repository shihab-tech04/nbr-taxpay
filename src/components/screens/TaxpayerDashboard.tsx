import {TaxPayTransactionGrid,TransactionSummaryCell,TransactionPartyCell} from '../ui/TaxPayTransactionGrid';
import {tableStatusBadgeClass} from '../../services/tableStatusGroup';
import {receiptParties} from '../../services/transactionReceiptParties';
import {paymentStatusLabel} from '../../services/paymentStatusDisplay';
import React, { useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import '../../styles/taxpay-dashboard-bento.css';
import { ArrowRight, CalendarDays, Download, FileCheck2, Receipt, RefreshCcw, Search, ShieldCheck, WalletCards } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { ASSESSMENT_YEARS } from '../../data/mockData';
import { taxpayerPreviewReceipts } from '../../services/taxpayerEvidence';
import { DemoServiceRecordsPanel } from './DemoServiceRecordsPanel';
import { CATEGORY_LABELS } from '../../data/paymentHeads';
import { type ServiceCategoryCode } from '../ui/ServiceCategoryTag';
import { TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import { taxpayerGreeting, isReturningTaxpayer } from '../../services/taxpayerGreeting';
import { AccountActivitySummary, type AccountActivityOverviewSnapshot } from './AccountActivitySummary';
import {PreviewBeneficiarySpending} from './PreviewBeneficiarySpending';
import {formatUiDateOnly, formatUiDateTime} from '../../utils/timeFormat';
import {AuthenticatedDashboardPosition} from './AuthenticatedDashboardPosition';
import {CorrectionInquiries} from './CorrectionInquiries';
import { DashboardPaymentDrafts } from './DashboardPaymentDrafts';
import {PreviewDashboardBento} from './PreviewDashboardBento';
import { BentoPaymentAnalytics } from './BentoPaymentAnalytics';
import { formatDashboardChartMoney, projectDashboardChartRecords, serviceForCategory, type DashboardChartRecord } from './dashboardBentoAnalytics';
import { simulationCategoryLabels } from '../../contracts/paymentSimulationContract';
import { sampleTinForUserNumber } from '../../data/sampleTinSuggestions';
import { maskTinForDisplay } from '../../services/tinDisplay';
import {DashboardEmptyState, DashboardJourneySectionShell, SharedTaxpayerOverview, type SharedDashboardServiceSlice} from './DashboardSharedComposition';
import type { PaymentFormDraft } from '../../services/accountPaymentFormDrafts';
import type { ChallanReceipt } from '../../types/tax';
import {illustrativeDashboardYears} from '../../data/dashboardIllustrativeExample';

type Category = 'all'|'income'|'source'|'travel';
const card = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5';
const fmt = (v:number) => new Intl.NumberFormat('en-BD').format(v);
export const TaxpayerDashboard: React.FC<{ onResumePaymentDraft?: (draft: PaymentFormDraft) => void }> = ({ onResumePaymentDraft }) => {
  const { language, receipts, taxpayerProfile, demoUser, previewAccount, userRole, navigate, selectReceipt, openAllTaxPayments } = useTaxState();
  const { user } = useAccountIdentity();
  const bn = language === 'bn';
  const tr = (en:string, bangla:string) => bn ? bangla : en;
  const registeredName = typeof user?.user_metadata?.taxpay_display_name === 'string'
    ? user.user_metadata.taxpay_display_name.trim() : '';
  const visibleName = registeredName || (previewAccount ? (bn ? previewAccount.nameBn : previewAccount.nameEn) : '');
  const greeting = taxpayerGreeting(language, new Date().getHours(), visibleName,
    Boolean(previewAccount) || isReturningTaxpayer(user?.created_at, user?.last_sign_in_at));
  const serviceName = (code: ServiceCategoryCode) => code === 'TRAVEL_TAX' ? tr('Travel tax','ভ্রমণ কর') : (CATEGORY_LABELS[code]?.[language] ?? code);
  // Verified-account activity already defaults to the newest year (2026-27).
  // Keep that prior working default when the v11 dashboard becomes visible.
  // Do not change the historical sample-only assessment-year list.
  const [yearChoice,setYearChoice] = useState<string|null>(null);
  // Signed-in financial figures must never switch to fictional examples.
  // Keep the verified-empty state until account-linked assessments are available.
  const [exampleMode]=useState(false);
  const accountYears=user ? [...new Set(['2026-2027',...ASSESSMENT_YEARS,...illustrativeDashboardYears])] : ASSESSMENT_YEARS;
  const defaultYear=user ? '2026-2027' : (ASSESSMENT_YEARS[0] || '2026-2027');
  const year=yearChoice&&accountYears.includes(yearChoice) ? yearChoice : defaultYear;
  const setYear=(value:string)=>setYearChoice(value);
  const [followupTab,setFollowupTab] = useState<'drafts'|'requests'>('drafts');
  const [category,setCategory] = useState<Category>('all');
  const [query,setQuery] = useState('');
  // Explicit demo activity ONLY. Payer-TIN fixtures do not establish credit ownership.
  const exampleRecords = useMemo(()=>taxpayerPreviewReceipts(receipts,taxpayerProfile.tin,userRole,demoUser,Boolean(user))
    .filter(r=>r.assessmentYear===year),[receipts,taxpayerProfile.tin,userRole,demoUser,user,year]);
  const classify = (kind:string):Category => {
    const x=kind.toUpperCase();
    if (x.includes('TRAVEL')) return 'travel';
    if (x.includes('SOURCE') || x.includes('WITHHOLD')) return 'source';
    return 'income';
  };
  const records = exampleRecords.filter(r=>(category==='all'||classify(String(r.paymentCategory))===category)
    && [r.challanNo,r.tokenNumber,r.paymentCategory].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const demoTotals = (['income','source','travel'] as Category[]).map(k=>exampleRecords.filter(r=>classify(String(r.paymentCategory))===k)
    .reduce((n,r)=>n+r.totalAmount,0));
  const sum = demoTotals.reduce((a,b)=>a+b,0);
  const filterLabels:{key:Category;en:string;bn:string}[] = [
    {key:'all',en:'All transactions',bn:'সব লেনদেন'},
    {key:'income',en:'Income tax',bn:'আয়কর'},
    {key:'source',en:'Source tax',bn:'উৎসে কর'},
    {key:'travel',en:'Travel tax',bn:'ভ্রমণ কর'}
  ];
  // These are payer-scoped preview transactions, never certified liabilities or credits.
  // An empty account must not be shown a fabricated zero balance.
  const amountOrDash = (value:number,hasRecords:boolean) => hasRecords ? '৳ '+fmt(value) : '—';
  const metrics=[
    {en:'Recorded income tax',bn:'নথিভুক্ত আয়কর',value:amountOrDash(demoTotals[0],exampleRecords.length>0),note:'Income-tax activity across recorded statuses',noteBn:'নথিভুক্ত সকল অবস্থার আয়কর লেনদেন'},
    {en:'Recorded source tax',bn:'নথিভুক্ত উৎসে কর',value:amountOrDash(demoTotals[1],exampleRecords.length>0),note:'Withholding activity across recorded statuses',noteBn:'নথিভুক্ত সকল অবস্থার উৎসে কর লেনদেন'},
    {en:'Recorded travel tax',bn:'নথিভুক্ত ভ্রমণ কর',value:amountOrDash(demoTotals[2],exampleRecords.length>0),note:'Travel-tax activity across recorded statuses',noteBn:'নথিভুক্ত সকল অবস্থার ভ্রমণ কর লেনদেন'},
    {en:'Payment records',bn:'পেমেন্ট রেকর্ড',value:exampleRecords.length?fmt(exampleRecords.length):'—',note:'Records in the selected year',noteBn:'নির্বাচিত করবর্ষের রেকর্ড'}
  ];
  const button='min-h-11 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700';
  const empty=(heading:string,detail:string)=><DashboardEmptyState icon="activity" title={heading} detail={detail}/>;
  const csv=()=>{
    const esc=(x:string|number)=>'"'+String(x).replace(/"/g,'""')+'"';
    const headings=bn?['রেফারেন্স','কর পরিশোধের ধরন','করবর্ষ','পরিমাণ ৳','ট্রেজারি অবস্থা']:['Reference','Category','Assessment year','Amount ৳','Treasury status'];
    const body=[headings,...records.map(r=>[r.challanNo,r.paymentCategory,r.assessmentYear,r.totalAmount,r.isSimulatedDemo && (r.treasuryStatus==='TREASURY_SCROLLED'||r.treasuryStatus==='GATEWAY_SUCCESS')?(bn?'ট্রেজারি অবস্থা যাচাই করা হয়নি':'Treasury status not verified'):r.treasuryStatus])]
      .map(r=>r.map(esc).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF'+body],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='Sohojkor_transactions.csv';a.click();URL.revokeObjectURL(url);
  };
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
  const serviceShortcut=<section className="taxpayer-services-shortcut rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5" aria-labelledby="taxpayer-dashboard-services-title">
    <div>
      <h2 id="taxpayer-dashboard-services-title" className="text-lg font-semibold text-taxpay-text">{tr('Tax payment services','কর পরিশোধ সেবা')}</h2>
      <p className="mt-1 text-sm text-taxpay-muted">{tr('Choose Tax with Return or Other Tax, then select an applicable payment type.','প্রথমে রিটার্নসহ কর অথবা অন্যান্য কর বেছে নিন। এরপর প্রযোজ্য কর পরিশোধের ধরন নির্বাচন করুন।')}</p>
    </div>
    <button type="button" className={button} onClick={()=>navigate('services')}>{tr('View payment services','পরিশোধ সেবাসমূহ দেখুন')}<ArrowRight size={16} aria-hidden="true" className="ml-2 inline"/></button>
  </section>;
  // Keep the approved recipient-first layout identical for fictional preview accounts.
  // Account capability controls all payments/recipient data; empty means no owner records.
  if (previewAccount && demoUser && !user) {
    return <PreviewDashboardBento
      key={previewAccount.id}
      profileId={previewAccount.id}
      demoUserId={demoUser.id}
      name={visibleName}
      language={language}
      onNavigate={route=>navigate(route)}
      onPay={()=>openAllTaxPayments()}
      onResumePaymentDraft={onResumePaymentDraft}
    />;
  }
  const renderAuthenticatedOverview = (snapshot: AccountActivityOverviewSnapshot) => {
    if (!user) return null;
    const ownerTin = snapshot.profileId
      ? sampleTinForUserNumber(Number(snapshot.profileId.slice(4))) ?? ''
      : '';
    const linked = snapshot.phase === 'linked' && Boolean(snapshot.profileId);
    const overviewMode: 'payer' | 'recipient' | 'empty' = !linked
      ? 'empty'
      : snapshot.payerTotalMinor > 0n
        ? 'payer'
        : snapshot.receivedTotalMinor > 0n
          ? 'recipient'
          : 'empty';
    const heroTotalMinor = overviewMode === 'recipient'
      ? snapshot.receivedTotalMinor
      : overviewMode === 'payer'
        ? snapshot.payerTotalMinor
        : 0n;
    const sourceRows = overviewMode === 'recipient'
      ? snapshot.yearTransactions.filter(
          (tx) =>
            tx.state === 'SIMULATED' &&
            tx.payer !== snapshot.profileId &&
            tx.allocations.some((a) => a.beneficiary === snapshot.profileId),
        )
      : snapshot.completedTransactions;
    const byCategory = new Map<string, bigint>();
    for (const tx of sourceRows) {
      const allocs = overviewMode === 'recipient'
        ? tx.allocations.filter((a) => a.beneficiary === snapshot.profileId)
        : tx.allocations;
      for (const alloc of allocs) {
        if (!Number.isSafeInteger(alloc.amountMinor) || alloc.amountMinor <= 0) continue;
        byCategory.set(alloc.category, (byCategory.get(alloc.category) ?? 0n) + BigInt(alloc.amountMinor));
      }
    }
    const heroServices: SharedDashboardServiceSlice[] = linked && heroTotalMinor > 0n
      ? [...byCategory.entries()]
          .filter(([, amountMinor]) => amountMinor > 0n)
          .sort((a, b) => (a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : 0))
          .slice(0, 3)
          .map(([cat, amountMinor]) => ({
            key: cat,
            label: simulationCategoryLabels[cat as keyof typeof simulationCategoryLabels]?.[language] ?? cat,
            amountMinor,
            formattedAmount: formatDashboardChartMoney(amountMinor, language),
          }))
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
              const resolvedTin = userMatch
                ? sampleTinForUserNumber(Number(userMatch[1])) ?? undefined
                : savedMatch?.[1];
              const savedPerson = resolvedTin ? snapshot.people.find((p) => p.tin === resolvedTin) : undefined;
              const resolvedName = savedPerson?.display_name?.trim()
                ? savedPerson.display_name.trim()
                : resolvedTin
                  ? `${tr('Taxpayer TIN ', 'করদাতার টিআইএন ')}${maskTinForDisplay(resolvedTin)}`
                  : '';
              return {
                taxpayerName: resolvedName,
                ...(resolvedTin ? { taxpayerTin: resolvedTin } : {}),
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
          chartRecords.push({
            id: tx.transactionId,
            year: snapshot.selectedYearLong,
            kind: serviceForCategory((byCat.keys().next().value ?? 'OTHER_TAX_PAYMENT') as ChallanReceipt['paymentCategory']),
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
      snapshot.people.map((p) => ({ tin: p.tin, tag: p.tag, relationship: p.relationship, display_name: p.display_name })),
      ownerTin,
    );
    const hasPayerData = analyticsProjection.totalMinor > 0n;
    const latestTx = overviewMode === 'recipient' ? snapshot.latestReceivedTx : snapshot.latestPayerTx;
    const heroStatusText = snapshot.phase === 'error'
      ? tr('Payment records could not be loaded. Refresh to retry.', 'পেমেন্ট রেকর্ড লোড করা যায়নি। আবার চেষ্টা করতে হালনাগাদ করুন।')
      : snapshot.phase === 'loading'
        ? tr('Loading your recorded payment activity…', 'আপনার পেমেন্ট কার্যক্রম লোড হচ্ছে…')
        : overviewMode === 'empty'
          ? (!linked
              ? tr('No payment profile is linked to this application account.', 'এই অ্যাপ অ্যাকাউন্টে কোনো পেমেন্ট প্রোফাইল সংযুক্ত নেই।')
              : tr('No completed payments have been recorded for this assessment year.', 'এই করবর্ষে কোনো সম্পন্ন পেমেন্ট রেকর্ড নেই।'))
          : (latestTx
              ? (overviewMode === 'recipient'
                  ? tr('Latest allocation paid on your behalf', 'আপনার পক্ষে সর্বশেষ বরাদ্দ')
                  : tr('Latest payment activity', 'সর্বশেষ পেমেন্ট')) +
                ': ' +
                formatDashboardChartMoney(BigInt(overviewMode === 'recipient'
                  ? latestTx.allocations
                      .filter((a) => a.beneficiary === snapshot.profileId)
                      .reduce((s, a) => s + a.amountMinor, 0)
                  : latestTx.amountMinor), language) +
                ' · ' +
                formatUiDateOnly(latestTx.createdAt, language, { timeZone: 'UTC' })
              : tr('Recorded scenario payment activity', 'নথিভুক্ত সিনারিও পেমেন্ট কার্যক্রম'));

    const journeyItems = snapshot.completedTransactions.length > 0
      ? snapshot.completedTransactions
      : sourceRows;

    return (
      <SharedTaxpayerOverview
        gridTestId="taxpayer-overview-bento"
        gridAttributes={{
          'data-drafts-empty': snapshot.draftCount === 0 ? 'true' : 'false',
          'data-dashboard-empty': heroTotalMinor === 0n ? 'true' : 'false',
        }}
        summaryPanelClassName={card}
        heroAriaLabel={tr('Payment and request summary', 'পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
        heroEyebrow={<><FileCheck2 size={17} aria-hidden="true"/>{overviewMode === 'recipient' ? tr('RECEIVED ALLOCATION', 'প্রাপ্ত বরাদ্দ') : tr('PAYMENT ACTIVITY', 'পেমেন্ট কার্যক্রম')} · {snapshot.selectedYearLong}</>}
        heroHeading={tr('Payments at a glance', 'এক নজরে আপনার পেমেন্ট')}
        sourceIndicator={tr('Application payment activity — not confirmed tax credits', 'অ্যাপের পেমেন্ট কার্যক্রম — নিশ্চিত কর ক্রেডিট নয়')}
        heroTotal={linked && heroTotalMinor > 0n ? formatDashboardChartMoney(heroTotalMinor, language) : '—'}
        heroStatusRole={snapshot.phase === 'error' ? 'alert' : 'status'}
        heroStatusText={heroStatusText}
        heroReceivedSummary={linked && snapshot.receivedTotalMinor > 0n ? (
          <p className="mt-1 text-sm tabular-nums opacity-95">
            {tr('Paid on your behalf', 'আপনার পক্ষে পরিশোধিত')}: {formatDashboardChartMoney(snapshot.receivedTotalMinor, language)} ({snapshot.receivedCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')})
          </p>
        ) : undefined}
        heroTotalMinorForChart={linked ? heroTotalMinor : 0n}
        heroServices={heroServices}
        heroChartAriaLabel={tr('Largest payment service share', 'সর্বোচ্চ সেবার অংশ')}
        heroChartLegendAriaLabel={tr('Payment service amounts', 'পেমেন্টের ধরন অনুযায়ী পরিমাণ')}
        heroLargestShareLabel={tr('Largest share', 'সর্বোচ্চ অংশ')}
        heroAction={
          <button
            type="button"
            className="taxpay-overview-feature__action"
            onClick={() => (heroTotalMinor > 0n ? navigate('history') : openAllTaxPayments())}
          >
            {heroTotalMinor > 0n ? tr('View payment history', 'পেমেন্ট ইতিহাস দেখুন') : tr('Make your first payment', 'প্রথম পেমেন্ট করুন')}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        }
        heroRetryAction={snapshot.phase === 'error' ? (
          <button type="button" data-testid="dashboard-retry-button" className="taxpay-overview-feature__action" onClick={snapshot.refresh}>
            <RefreshCcw size={16} aria-hidden="true" />{tr('Retry', 'আবার চেষ্টা করুন')}
          </button>
        ) : undefined}
        metricsAriaLabel={tr('Payment and request summary', 'পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
        metrics={[
          {
            key: 'completed',
            label: tr('Completed payments', 'সম্পন্ন পেমেন্ট'),
            value: snapshot.phase === 'linked' && snapshot.completedCount !== null
              ? snapshot.completedCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
              : '—',
            onClick: () => navigate('history'),
          },
          {
            key: 'drafts',
            label: tr('Saved drafts', 'সংরক্ষিত খসড়া'),
            value: snapshot.countsPhase === 'ready' && snapshot.draftCount !== null
              ? snapshot.draftCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
              : '—',
            onClick: focusSavedDrafts,
          },
          {
            key: 'requests',
            label: tr('Correction requests', 'সংশোধনের আবেদন'),
            value: snapshot.countsPhase === 'ready' && snapshot.correctionCount !== null
              ? snapshot.correctionCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
              : '—',
            onClick: focusCorrectionRequests,
          },
        ]}
        followups={{
          containerAriaLabel: tr('Follow-ups', 'পরবর্তী করণীয়'),
          title: tr('Follow-ups', 'পরবর্তী করণীয়'),
          tabGroupAriaLabel: tr('Follow-up type', 'পরবর্তী করণীয়ের ধরন'),
          activeTab: followupTab,
          onSelectTab: setFollowupTab,
          draftsLabel: tr('Drafts', 'খসড়া'),
          draftsCount: snapshot.countsPhase === 'ready' && snapshot.draftCount !== null
            ? snapshot.draftCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
            : '—',
          draftsControlsId: 'taxpayer-dashboard-draft-section',
          requestsLabel: tr('Requests', 'আবেদন'),
          requestsCount: snapshot.countsPhase === 'ready' && snapshot.correctionCount !== null
            ? snapshot.correctionCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
            : '—',
          requestsControlsId: 'taxpayer-dashboard-requests-panel',
          children: <>
            <div className="taxpay-bento-drafts" id="taxpayer-dashboard-draft-section" tabIndex={-1} hidden={followupTab !== 'drafts'}>
              {onResumePaymentDraft ? (
                <DashboardPaymentDrafts language={language} onResume={onResumePaymentDraft} onStartPayment={openAllTaxPayments} />
              ) : (
                <DashboardEmptyState
                  icon="draft"
                  title={tr('No saved payment drafts', 'কোনো সংরক্ষিত খসড়া নেই')}
                  detail={tr('Draft actions are unavailable in this view.', 'এই দৃশ্যে খসড়ার কাজ পাওয়া যাচ্ছে না।')}
                />
              )}
            </div>
            <section id="taxpayer-dashboard-requests-panel" tabIndex={-1} hidden={followupTab !== 'requests'} className={card + ' taxpay-bento-corrections'} aria-labelledby="taxpayer-dashboard-requests-summary-title">
              <div className="taxpay-unified-followups__empty">
                <h3 id="taxpayer-dashboard-requests-summary-title" className="text-base font-semibold text-taxpay-text">
                  {tr('Correction requests', 'সংশোধনের আবেদন')}
                </h3>
                <p className="text-sm text-taxpay-muted">
                  {snapshot.countsPhase === 'ready' && snapshot.correctionCount !== null
                    ? snapshot.correctionCount > 0
                      ? tr(
                          `${snapshot.correctionCount.toLocaleString('en-BD')} correction request(s) recorded on this account. Open the register below to review or submit an inquiry.`,
                          `এই অ্যাকাউন্টে ${snapshot.correctionCount.toLocaleString('bn-BD')}টি সংশোধনের আবেদন নথিভুক্ত আছে। পর্যালোচনা বা নতুন অনুসন্ধানের জন্য নিচের তালিকা দেখুন।`,
                        )
                      : tr(
                          'No correction requests recorded yet. Use the register below to submit an evidence-pending inquiry.',
                          'এখনো কোনো সংশোধনের আবেদন নথিভুক্ত নেই। প্রমাণের অপেক্ষায় থাকা অনুসন্ধান জমা দিতে নিচের তালিকা ব্যবহার করুন।',
                        )
                    : tr('Review or submit private correction inquiries below.', 'নিচের তালিকায় ব্যক্তিগত সংশোধনের অনুসন্ধান দেখুন বা জমা দিন।')}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className="taxpay-unified-text-link" onClick={focusCorrectionRequests}>
                    {tr('Jump to correction register', 'সংশোধনের তালিকায় যান')} <ArrowRight size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="taxpay-unified-text-link" onClick={() => navigate('corrections')}>
                    {tr('Open corrections page', 'সংশোধন পাতা খুলুন')} <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>
          </>,
        }}
        analyticsSlot={
          <BentoPaymentAnalytics
            records={chartRecords}
            people={snapshot.people.map((p) => ({ tin: p.tin, tag: p.tag, relationship: p.relationship, display_name: p.display_name }))}
            year={snapshot.selectedYearLong}
            ownerTin={ownerTin}
            language={language}
            loadState={snapshot.phase === 'error' ? 'error' : snapshot.phase === 'loading' ? 'loading' : 'ready'}
            hasReceivedOnly={linked && snapshot.payerTotalMinor === 0n && snapshot.receivedTotalMinor > 0n}
            sourceLoadError={snapshot.phase === 'error'}
            allowExamples={false}
            previewOnlyExamples={false}
            zeroAsDash={!hasPayerData}
            onRetry={snapshot.refresh}
            onManageBeneficiaries={() => navigate('beneficiaries')}
            onOpenBeneficiary={(tin) => navigate('beneficiaries', { openBeneficiaryTin: tin, returnTo: 'taxpayer_home' })}
            onOpenHistory={(tag, service, recipientTin) => navigate('history', {
              ...(tag ? { dashboardTagFilter: tag } : {}),
              ...(service && service !== 'all' ? { dashboardService: service } : {}),
              ...(recipientTin ? { dashboardRecipientTin: recipientTin } : {}),
              ...(snapshot.selectedYear ? { dashboardYear: snapshot.selectedYear } : {}),
            })}
          />
        }
        journeySlot={
          <DashboardJourneySectionShell
            panelClassName={card}
            wrapperClassName="taxpay-bento-recent"
            titleId="taxpayer-recent-activity-title"
            title={tr('My tax journey', 'আমার কর যাত্রা')}
            headerAction={journeyItems.length > 0 ? (
              <button type="button" className="taxpay-unified-text-link" onClick={() => navigate('history')}>
                {tr('View all activity', 'সব কার্যক্রম দেখুন')} <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : undefined}
          >
            {journeyItems.length > 0 ? (
              <ol className="taxpay-unified-timeline">
                {[...journeyItems]
                  .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
                  .slice(0, 5)
                  .map((tx) => {
                    const minor = overviewMode === 'recipient'
                      ? BigInt(tx.allocations.filter((a) => a.beneficiary === snapshot.profileId).reduce((s, a) => s + a.amountMinor, 0))
                      : BigInt(tx.amountMinor);
                    return (
                      <li key={tx.transactionId}>
                        <div>
                          <strong>{tx.payer === snapshot.profileId ? tr('Recorded payment', 'নথিভুক্ত পেমেন্ট') : tr('Paid on your behalf', 'আপনার পক্ষে পরিশোধিত')}</strong>
                          <p>{formatUiDateOnly(tx.createdAt, language, { timeZone: 'UTC' })}</p>
                        </div>
                        <strong className="tabular-nums">{formatDashboardChartMoney(minor, language)}</strong>
                        <button type="button" className="taxpay-unified-text-link" onClick={() => navigate('history')}>
                          {tr('Open payment history', 'পেমেন্টের ইতিহাস দেখুন')}
                        </button>
                      </li>
                    );
                  })}
              </ol>
            ) : (
              <DashboardEmptyState
                icon="journey"
                title={snapshot.phase === 'loading'
                  ? tr('Loading your tax journey…', 'আপনার কর যাত্রা লোড হচ্ছে…')
                  : snapshot.phase === 'error'
                    ? tr('Payment activity unavailable', 'পেমেন্ট কার্যক্রম পাওয়া যায়নি')
                    : tr('Your tax journey is empty', 'আপনার কর যাত্রা ফাঁকা')}
                detail={tr('Completed payments for this assessment year will appear here.', 'এই করবর্ষের সম্পন্ন পেমেন্টগুলো এখানে দেখা যাবে।')}
              />
            )}
          </DashboardJourneySectionShell>
        }
      />
    );
  };
  return <TaxpayerPageShell data-dashboard-view={user ? 'true' : undefined} className={`taxpayer-workspace mx-auto max-w-7xl space-y-4 pb-12 ${bn?'font-bengali':''}`}>
    <section aria-label={tr('Welcome','স্বাগতম')} className="space-y-1 px-1">
      <p className="text-sm text-taxpay-muted">{greeting.salutation}</p>
      <p className="text-lg font-semibold text-taxpay-text">{greeting.welcome}</p>
    </section>
    {user ? <TaxpayerPageHeading className="taxpayer-dashboard-header taxpayer-dashboard-header--overview"
      title={tr('Your tax overview','আপনার করের সারসংক্ষেপ')}
      description={tr('Payments, recipients and follow-ups for your assessment year.','আপনার করবর্ষের পেমেন্ট, প্রাপক ও পরবর্তী করণীয়।')}
      actions={<label className="taxpay-unified-year">{tr('Assessment year','করবর্ষ')}
        <select aria-label={tr('Assessment year','করবর্ষ')} value={year} onChange={e=>setYear(e.target.value)}>{accountYears.map(y=><option key={y} value={y}>{y}</option>)}</select>
      </label>} /> : <TaxpayerPageHeading className="taxpayer-dashboard-header" title={tr('Overview','সংক্ষিপ্ত বিবরণ')}
      description={previewAccount ? `${tr('User ID','ইউজার আইডি')}: ${previewAccount.id}` : undefined}
      actions={<div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">{tr('Assessment year','করবর্ষ')}
          <select value={year} onChange={e=>setYear(e.target.value)} className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800">{accountYears.map(y=><option key={y} value={y}>{y}</option>)}</select>
        </label>
        <button type="button" className={button} disabled={!records.length} onClick={csv}><Download size={15} className="mr-2 inline" aria-hidden="true"/>{tr('Export CSV','CSV রপ্তানি')}</button>
      </div>} />}
    {user ? <>
      <AccountActivitySummary ownerUid={user.id} language={language}
        dashboardYear={year} onDashboardYearChange={setYear}
        onNavigate={(route) => navigate(route)}
        onOpenCorrections={focusCorrectionRequests}
        renderSharedOverview={renderAuthenticatedOverview} />
      <CorrectionInquiries authenticatedUserId={user.id} language={language} dashboard />
      {serviceShortcut}
      <p className="text-sm text-taxpay-muted" role="status">
        {tr('Verified tax totals and posted tax credits for this year are not linked to this account. Check your tax ledger below for available records.',
          'এই করবর্ষের যাচাইকৃত করের পরিমাণ ও নথিভুক্ত কর ক্রেডিট এই অ্যাকাউন্টে যুক্ত নেই। পাওয়া তথ্য দেখতে নিচের কর লেজার দেখুন।')}
      </p>
      <AuthenticatedDashboardPosition language={language} year={year} years={accountYears} exampleMode={exampleMode}
        onSelectYear={setYear} onNavigate={(route)=>navigate(route)} onOpenCorrections={focusCorrectionRequests} />
    </> : <>
    {previewAccount && <section className="taxpay-bento-hero" aria-label={tr('Payment shortcuts','পেমেন্টের শর্টকাট')}>
      <h2>{tr('What would you like to do?','আপনি কী করতে চান?')}</h2>
      <p>{tr('Use the existing payment journey or start separate travel tax.','বিদ্যমান পেমেন্ট যাত্রা অথবা পৃথক ভ্রমণ কর শুরু করুন।')}</p>
      <div className="taxpay-bento-hero__actions">
        <button type="button" className="taxpay-bento-hero__secondary" onClick={()=>openAllTaxPayments()}>{tr('Pay tax','কর পরিশোধ')}<ArrowRight size={16}/></button>
      </div>
    </section>}
    {previewAccount && onResumePaymentDraft && <div className="taxpay-bento-drafts">
      <DashboardPaymentDrafts language={language} onResume={onResumePaymentDraft}/>
    </div>}
    {previewAccount && demoUser && !user && <>
      <PreviewBeneficiarySpending profileId={previewAccount.id} language={language}/>
      <DemoServiceRecordsPanel userId={demoUser.id} language={language}/>
    </>}
    <section aria-label={tr('Payment records summary','পেমেন্ট রেকর্ডের সারসংক্ষেপ')} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map((m,i)=><article className={card} key={m.en}>
        <div className="flex justify-between gap-2"><p className="text-sm text-slate-500">{tr(m.en,m.bn)}</p><span data-payment-service={i===1?'SOURCE_TAX_DEPOSIT':i===2?'TRAVEL_TAX':'TAX_WITH_RETURN'} className="taxpayer-dashboard__category-icon rounded-lg p-2">{i===1?<ShieldCheck size={19} aria-hidden="true"/>:i===2?<Receipt size={19} aria-hidden="true"/>:<WalletCards size={19} aria-hidden="true"/>}</span></div>
        <p className="mt-4 break-words text-xl font-semibold text-slate-800 sm:text-2xl">{m.value}</p>
        <span className="sr-only">{tr(m.note,m.noteBn)}</span>
      </article>)}
    </section>
    <div className="flex justify-end">
      <button className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-blue-900 underline underline-offset-2" type="button" onClick={()=>navigate('ledger')}>
        {tr('Tax ledger','কর লেজার')}<ArrowRight size={14} aria-hidden="true"/>
      </button>
    </div>
    {serviceShortcut}
    <div className="grid gap-4 lg:grid-cols-[minmax(285px,1fr)_minmax(0,2.1fr)]">
      <section className={card} aria-labelledby="composition-heading">
        <h2 id="composition-heading" className="text-base font-semibold text-slate-800">{tr('Payment composition','পেমেন্টের বিভাজন')}</h2>
        <p className="mt-1 text-xs text-slate-500">{tr('Activity by payment category','খাতভিত্তিক লেনদেন')}</p>
        {exampleRecords.length?<><div role="img" aria-label={tr('Transaction category breakdown','খাতভিত্তিক লেনদেন')} className="relative mx-auto my-6 h-52 w-52 rounded-full" style={{background:`conic-gradient(var(--service-return-primary) 0% ${100*demoTotals[0]/(sum||1)}%, var(--service-withholding-primary) ${100*demoTotals[0]/(sum||1)}% ${100*(demoTotals[0]+demoTotals[1])/(sum||1)}%, var(--service-other-primary) ${100*(demoTotals[0]+demoTotals[1])/(sum||1)}% 100%)`}}><div className="absolute inset-[54px] flex items-center justify-center rounded-full bg-white text-center text-xs font-semibold text-slate-700">{tr('Activity breakdown','লেনদেনের বিভাজন')}</div></div>
        {[tr('Income tax','আয়কর'),tr('Source tax','উৎসে কর'),tr('Travel tax','ভ্রমণ কর')].map((label,i)=><div className="flex items-center justify-between border-t border-slate-100 py-3 text-sm" key={label}><p><span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${['taxpayer-category-legend__swatch--income','taxpayer-category-legend__swatch--source','taxpayer-category-legend__swatch--travel'][i]}`}/>{label}</p><p className="font-semibold">৳ {fmt(demoTotals[i])}</p></div>)}</>:
        empty(tr('No activity to summarize','সারসংক্ষেপের তথ্য নেই'),tr('No payment records for this assessment year.','এই করবর্ষে কোনো পেমেন্ট রেকর্ড নেই।'))}
      </section>
      <section className={card} aria-labelledby="activity-heading">
        <div className="flex items-start justify-between"><div><h2 id="activity-heading" className="text-base font-semibold text-slate-800">{tr('Transaction activity','লেনদেনের কার্যক্রম')}</h2><p className="mt-1 text-xs text-slate-500">{tr('Recorded payments by selected category','নির্বাচিত খাতে নথিভুক্ত পেমেন্ট')}</p></div><CalendarDays size={20} className="text-blue-700"/></div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={tr('Category filter','খাতের ফিল্টার')}>
          {filterLabels.map(f=><button key={f.key} type="button" aria-pressed={category===f.key} data-payment-service={f.key==='source'?'SOURCE_TAX_DEPOSIT':f.key==='travel'?'TRAVEL_TAX':f.key==='income'?'TAX_WITH_RETURN':undefined} className={`taxpayer-dashboard__category-filter min-h-11 rounded-lg border px-2 text-xs font-medium ${category===f.key?'border-blue-700 bg-blue-50 text-blue-900':'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`} onClick={()=>setCategory(f.key)}>{tr(f.en,f.bn)}</button>)}
        </div>
        {records.length?<div className="mt-8 flex h-64 items-end gap-2 border-b border-slate-200 pb-6" role="img" aria-label={tr('Transaction amounts by record','রেকর্ড অনুযায়ী লেনদেনের পরিমাণ')}>
          {records.slice(0,12).map((r,i)=>{const max=Math.max(...records.map(x=>x.totalAmount),1);return <div key={r.id} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2"><p className="text-[10px] text-slate-500">{fmt(r.totalAmount)}</p><div data-payment-service={r.paymentCategory} className="taxpayer-dashboard__category-bar w-full max-w-12 rounded-t-md" style={{height:Math.max(4,r.totalAmount/max*185)}}/><p className="text-[10px] text-slate-500">{i+1}</p></div>})}
        </div>:<div className="mt-5">{empty(tr('No activity for this selection','এই বাছাইয়ে লেনদেন নেই'),tr('No transactions match the selected category.','নির্বাচিত খাতে কোনো লেনদেন নেই।'))}</div>}
      </section>
    </div>
    <div className="grid gap-4 lg:grid-cols-3">
      <section className={card}><h2 className="text-base font-semibold">{tr('TDS & advance tax','টিডিএস ও অগ্রিম কর')}</h2>
        <p className="mt-3 text-sm font-medium text-slate-700">{tr('Recognized TDS / AIT','স্বীকৃত টিডিএস / এআইটি')}: {tr('Not available','পাওয়া যাচ্ছে না')}</p>
        <button className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-800" type="button" onClick={()=>navigate('ledger')}>{tr('Check tax ledger','কর লেজার দেখুন')}<ArrowRight size={16}/></button>
      </section>
      <section className={card}><h2 className="text-base font-semibold">{tr('Challan & reconciliation','চালান ও সমন্বয়')}</h2>
        <p className="mt-3 text-sm font-medium text-slate-700">{tr('Government challan','সরকারি চালান')}: {tr('Not available','পাওয়া যাচ্ছে না')}</p>
        <button className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-800" type="button" onClick={()=>navigate('certificates')}>{tr('View documents','নথি দেখুন')}<ArrowRight size={16}/></button>
      </section>
      <section className={card}><h2 className="text-base font-semibold">{tr('Payment lifecycle','পেমেন্টের জীবনচক্র')}</h2>
        {[
          ['Payment initiated','পেমেন্ট শুরু হয়েছে'],
          ['Gateway processing','গেটওয়ে প্রক্রিয়াকরণ'],
          ['Treasury confirmed','ট্রেজারি নিশ্চিতকরণ'],
          ['Ledger reconciled','লেজার সমন্বয়']
        ].map(([enStep,bnStep],i)=><div key={enStep} className="flex items-start gap-3 border-b border-slate-100 py-3"><div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-xs font-semibold text-blue-800">{String(i+1).padStart(2,'0')}</div><div><p className="text-sm font-semibold text-slate-700">{tr(enStep,bnStep)}</p><p className="text-xs text-slate-500">{tr('Status not established','অবস্থা নিশ্চিত নয়')}</p></div></div>)}
        <button className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-800" type="button" onClick={()=>navigate('journey')}>{tr('Full payment journey','সম্পূর্ণ পেমেন্ট যাত্রা')}<ArrowRight size={16}/></button>
      </section>
    </div>
    <section className="taxpayer-records-panel taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white" aria-labelledby="transactions-heading">
      <header className="taxpay-office-register__toolbar" data-testid="taxpay-office-register-toolbar">
        <div className="taxpay-office-register__identity">
          <div>
            <h2 id="transactions-heading" className="taxpay-office-register__title">{tr('Payment & transaction records','পেমেন্ট ও লেনদেন রেকর্ড')}</h2>
            <p className="taxpay-office-register__description">{tr('Select a record to view its status','অবস্থা দেখতে একটি রেকর্ড নির্বাচন করুন')}</p>
          </div>
          <span className="taxpay-office-register__count" role="status" aria-live="polite">
            {records.length}{exampleRecords.length!==records.length?' / '+exampleRecords.length:''} {tr('records','রেকর্ড')}
          </span>
        </div>
        <div className="taxpay-office-register__actions">
          <label className="taxpay-office-register__search" title={tr('Search transactions','লেনদেন খুঁজুন')}>
            <span className="taxpay-office-register__search-label">{tr('Search transactions','লেনদেন খুঁজুন')}</span>
            <span className="taxpay-record-toolbar__search" title={tr('Search reference or type','রেফারেন্স বা খাত খুঁজুন')}>
              <Search size={16} aria-hidden="true"/>
              <input type="search" value={query} onChange={e=>setQuery(e.target.value)}
                aria-label={tr('Search transactions','লেনদেন খুঁজুন')}
                title={tr('Search reference or type','রেফারেন্স বা খাত খুঁজুন')}
                placeholder={tr('Search reference or type','রেফারেন্স বা খাত খুঁজুন')}/>
            </span>
          </label>
          <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-taxpay-border bg-white px-3 text-sm font-semibold text-taxpay-primary hover:bg-taxpay-light" onClick={()=>navigate('history')}>{tr('Open transaction history','লেনদেনের ইতিহাস খুলুন')}<ArrowRight size={16} aria-hidden="true"/></button>
        </div>
      </header>
      {records.length?<div>
        <TaxPayTransactionGrid language={language} rows={records.slice(0,10)} getRowKey={r=>r.id}
          ariaLabel={tr('Payment and transaction records','পেমেন্ট ও লেনদেন রেকর্ড')}
          testId="taxpayer-dashboard-transaction-table" mobileTestId="taxpayer-dashboard-mobile-records"
          onViewRow={r=>selectReceipt(r.id)}
          cells={{
            head:r=><TransactionSummaryCell language={language} values={[...new Set(r.allocationItems?.length?r.allocationItems.map(a=>language==='bn'?a.paymentServiceBn:a.paymentServiceEn):r.items.map(a=>a.headNameEn))]} secondary={serviceName(r.paymentCategory)} reference={r.challanNo}/>,
            date:r=><div className="space-y-1"><time dateTime={r.createdAt}>{formatUiDateTime(r.createdAt,language)}</time><TransactionSummaryCell language={language} values={[...new Set(r.allocationItems?.length?r.allocationItems.map(a=>a.assessmentYear):r.paymentCategory==='TRAVEL_TAX'?[]:[r.assessmentYear])]}/></div>,
            by:r=><TransactionPartyCell language={language} parties={r.payerName?[{name:r.payerName,tin:r.payerTin}]:[]}/>,
            for:r=><TransactionPartyCell language={language} parties={receiptParties(r,language)}/>,
            status:r=><span className={tableStatusBadgeClass(r.isSimulatedDemo && (r.treasuryStatus === 'TREASURY_SCROLLED' || r.treasuryStatus === 'GATEWAY_SUCCESS') ? 'NOT_VERIFIED' : r.treasuryStatus)}>{r.isSimulatedDemo && (r.treasuryStatus === 'TREASURY_SCROLLED' || r.treasuryStatus === 'GATEWAY_SUCCESS') ? tr('Treasury status not verified','ট্রেজারির অবস্থা যাচাই হয়নি') : paymentStatusLabel(r.treasuryStatus,language,Boolean(r.isSimulatedDemo))}</span>,
            amount:r=><p className="font-semibold tabular-nums whitespace-nowrap">৳ {fmt(r.totalAmount)}</p>
          }}/>
      </div>:
      <div className="p-4">{empty(tr('No matching transactions','মিল পাওয়া যায়নি'),tr('Try another assessment year or category.','অন্য করবর্ষ বা খাত নির্বাচন করুন।'))}</div>}
    </section>
    </>}
  </TaxpayerPageShell>;
};

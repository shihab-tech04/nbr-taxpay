import React from 'react';
import { ArrowRight, FileCheck2, RefreshCcw } from 'lucide-react';
import type { PaymentFormDraft } from '../../../services/accountPaymentFormDrafts';
import type { Beneficiary } from '../../../services/beneficiaries';
import { DEMO_USERS } from '../../../data/demoUsers';
import { previewCorrectionStatus, type PreviewCorrectionRecord } from '../../../services/previewCorrections';
import { activePreviewSession } from '../../../services/previewAccountSession';
import type { Language } from '../../../types/tax';
import { BentoPaymentAnalytics } from '../BentoPaymentAnalytics';
import { UiButton } from '../../ui/Controls';
import { DashboardPaymentDrafts } from '../DashboardPaymentDrafts';
import { buildHeroServiceSlices, DashboardEmptyState, DashboardJourneySectionShell, SharedTaxpayerOverview } from '../DashboardSharedComposition';
import {
  formatDashboardChartMoney,
  projectDashboardChartRecords,
  type DashboardChartService,
  type DashboardChartSource,
} from '../dashboardBentoAnalytics';
import {
  STORY_KIND_LABELS,
  STORY_PANEL_CLASS,
  formatStoryAmount,
  formatStoryDate,
  type StoryRecordItem,
  type StoryState,
} from './storyFixture';

export interface User1OverviewSectionProps {
  language: Language;
  year: string;
  overviewSource: DashboardChartSource;
  overviewCompletedRows: readonly StoryRecordItem[];
  dashboardChartRecords: readonly StoryRecordItem[];
  savedTagPeople: readonly Beneficiary[];
  scoped: readonly StoryRecordItem[];
  sqlLoading: boolean;
  sqlLoadError: boolean;
  localQaScenario: boolean;
  authorizedPreviewScenario: boolean;
  recordedCorrections: {
    phase: string;
    count: number | null;
    rows: readonly PreviewCorrectionRecord[];
    retry: () => void;
  };
  previewAccountId: string | undefined;
  savedDraftCount: number | null;
  onSavedDraftCountChange: (count: number | null) => void;
  draftHelpVisible: boolean;
  onToggleDraftHelp: () => void;
  followupTab: 'drafts' | 'requests';
  onSelectFollowupTab: (tab: 'drafts' | 'requests') => void;
  onResumePaymentDraft?: (draft: PaymentFormDraft) => void;
  onOpenAllTaxPayments: () => void;
  onSelectOverviewSource: (source: DashboardChartSource) => void;
  onNavigate: (route: string, params?: Record<string, unknown>) => void;
  onSelectRecord: (item: StoryRecordItem) => void;
  onPayAgain: (item: StoryRecordItem) => void;
  renderStatusBadge: (state: StoryState) => React.ReactNode;
  compareNewestFirst: (a: StoryRecordItem, b: StoryRecordItem) => number;
}

export const User1OverviewSection: React.FC<User1OverviewSectionProps> = ({
  language,
  year,
  overviewSource,
  overviewCompletedRows,
  dashboardChartRecords,
  savedTagPeople,
  scoped,
  sqlLoading,
  sqlLoadError,
  localQaScenario,
  authorizedPreviewScenario,
  recordedCorrections,
  previewAccountId,
  savedDraftCount,
  onSavedDraftCountChange,
  draftHelpVisible,
  onToggleDraftHelp,
  followupTab,
  onSelectFollowupTab,
  onResumePaymentDraft,
  onOpenAllTaxPayments,
  onSelectOverviewSource,
  onNavigate,
  onSelectRecord,
  onPayAgain,
  renderStatusBadge,
  compareNewestFirst,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

  const completedPayments = overviewCompletedRows.length;
  const hasItemizedAccountAllocations =
    projectDashboardChartRecords(dashboardChartRecords, year, 'recorded', savedTagPeople, DEMO_USERS.user1.tin).totalMinor > 0n;
  const overviewProjection = projectDashboardChartRecords(
    dashboardChartRecords,
    year,
    overviewSource,
    savedTagPeople,
    DEMO_USERS.user1.tin,
  );
  const overviewHasAmount = !(overviewSource === 'recorded' && sqlLoadError) && overviewProjection.totalMinor > 0n;
  const overviewServiceNames: Record<DashboardChartService, string> = {
    income: tr('Tax with return', 'রিটার্নের সঙ্গে কর'),
    ait: tr('Advance tax', 'অগ্রিম কর'),
    tds: tr('Source tax', 'উৎসে কর'),
    other: tr('Other Tax', 'অন্যান্য কর'),
    travel: tr('Travel tax', 'ভ্রমণ কর'),
  };
  const overviewServices = buildHeroServiceSlices(
    overviewProjection.byService.map((item) => ({
      key: item.key,
      label: overviewServiceNames[item.key],
      amountMinor: item.amountMinor,
    })),
    language,
    formatDashboardChartMoney,
  );
  const compactEmptyOverview =
    overviewSource === 'recorded' && !localQaScenario && !hasItemizedAccountAllocations && Boolean(onResumePaymentDraft);
  const correctionRequests =
    overviewSource === 'example'
      ? scoped.filter((x) => x.state === 'REQUESTED' && (x.kind === 'refund' || x.kind === 'adjustment'))
      : [];
  const correctionRequestCount: number | null =
    authorizedPreviewScenario && !localQaScenario
      ? recordedCorrections.count
      : overviewSource === 'example'
        ? correctionRequests.length
        : null;

  const openOverviewPayments = () =>
    onNavigate('history', {
      dashboardSource: overviewSource,
      dashboardOnlyCompleted: true,
      dashboardYear: year,
    });
  const openSavedDrafts = () => {
    onSelectFollowupTab('drafts');
    const list = document.getElementById('taxpayer-dashboard-draft-section');
    if (list && previewAccountId === 'user1' && activePreviewSession()?.profileId === 'user1') {
      list.scrollIntoView({ behavior: 'smooth', block: 'start' });
      list.focus({ preventScroll: true });
    } else {
      onToggleDraftHelp();
    }
  };
  const focusCorrectionRequests = () => {
    onSelectFollowupTab('requests');
    const target = document.getElementById('dashboard-correction-requests');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target?.focus({ preventScroll: true });
  };
  const latestOverviewRow =
    overviewHasAmount && overviewCompletedRows.length ? [...overviewCompletedRows].sort(compareNewestFirst)[0] : null;

  return (
    <SharedTaxpayerOverview
      gridTestId="taxpayer-overview-bento"
      gridAttributes={{
        'data-drafts-empty': savedDraftCount === 0 ? 'true' : 'false',
        'data-dashboard-empty': compactEmptyOverview ? 'true' : 'false',
      }}
      summaryPanelClassName={STORY_PANEL_CLASS}
      heroAriaLabel={tr('Payment and request summary', 'পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
      heroEyebrow={
        <>
          <FileCheck2 size={17} aria-hidden="true" />
          {tr('PAYMENT ACTIVITY', 'পেমেন্ট কার্যক্রম')} · {year}
        </>
      }
      heroHeading={tr('Payments at a glance', 'এক নজরে আপনার পেমেন্ট')}
      heroHiddenSubheading={tr('Payment and request summary', 'পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
      sourceIndicator={
        overviewSource === 'example'
          ? tr('Example activity (simulated) — not real payments or tax credits', 'উদাহরণভিত্তিক কার্যক্রম (সিমুলেশন) — প্রকৃত পেমেন্ট বা কর ক্রেডিট নয়')
          : tr('Payments linked to this session — not verified tax credits', 'এই সেশনের পেমেন্ট — যাচাইকৃত কর ক্রেডিট নয়')
      }
      heroTotal={overviewHasAmount ? formatDashboardChartMoney(overviewProjection.totalMinor, language) : '—'}
      heroStatusText={
        overviewHasAmount
          ? latestOverviewRow
            ? `${tr('Latest payment activity', 'সর্বশেষ পেমেন্ট কার্যক্রম')}: ${formatStoryAmount(latestOverviewRow.amount, bn)} · ${formatStoryDate(latestOverviewRow.date, bn)}`
            : tr('Payer-initiated allocations for this assessment year', 'এই করবর্ষে আপনার শুরু করা পেমেন্ট বরাদ্দ')
          : overviewSource === 'recorded' && sqlLoadError
            ? tr('Payment records could not be loaded', 'পেমেন্ট রেকর্ড লোড করা যায়নি')
            : tr('No itemized payments for this year', 'এই করবর্ষে কোনো বিস্তারিত পেমেন্ট নেই')
      }
      heroTotalMinorForChart={overviewHasAmount ? overviewProjection.totalMinor : 0n}
      heroServices={overviewHasAmount ? overviewServices : []}
      heroChartAriaLabel={tr('Distribution of payer-initiated payment activity', 'আপনার শুরু করা পেমেন্টের বিভাজন')}
      heroChartLegendAriaLabel={tr('Payment service amounts', 'পেমেন্টের ধরন অনুযায়ী পরিমাণ')}
      heroLargestShareLabel={tr('Largest share', 'সর্বোচ্চ অংশ')}
      heroAction={
        <a
          href="?action=history"
          className="taxpay-overview-feature__action"
          onClick={(event) => {
            event.preventDefault();
            openOverviewPayments();
          }}
        >
          {tr('View payment history', 'পেমেন্ট ইতিহাস দেখুন')}
          <ArrowRight size={16} aria-hidden="true" />
        </a>
      }
      heroRetryAction={
        overviewSource === 'recorded' && sqlLoadError ? (
          <UiButton
            type="button"
            variant="outline"
            data-testid="dashboard-retry-button"
            className="taxpay-overview-feature__action"
            onClick={() => window.dispatchEvent(new Event('taxpay:story-payments-recovered'))}
          >
            <RefreshCcw size={16} aria-hidden="true" />
            {tr('Retry', 'আবার চেষ্টা করুন')}
          </UiButton>
        ) : undefined
      }
      metricsAriaLabel={tr('Payment and request summary', 'পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
      metricsIconSize={17}
      metrics={[
        {
          key: 'completed',
          label: tr('Completed payments', 'সম্পন্ন পেমেন্ট'),
          value: overviewSource === 'recorded' && (sqlLoadError || sqlLoading) ? '—' : completedPayments,
          onClick: openOverviewPayments,
        },
        {
          key: 'drafts',
          label: tr('Saved drafts', 'সংরক্ষিত খসড়া'),
          value: savedDraftCount === null ? '—' : savedDraftCount,
          ariaExpanded: draftHelpVisible && !(savedDraftCount !== null && savedDraftCount > 0),
          onClick: openSavedDrafts,
        },
        {
          key: 'requests',
          label: tr('Correction requests', 'সংশোধনের আবেদন'),
          value: correctionRequestCount === null ? '—' : correctionRequestCount,
          onClick: focusCorrectionRequests,
        },
      ]}
      summaryFooterSlot={
        draftHelpVisible && !(savedDraftCount !== null && savedDraftCount > 0) ? (
          <p className="taxpay-summary-draft-hint" role="status">
            {savedDraftCount === null
              ? tr('Draft count unavailable. Login or refresh to check again.', 'খসড়ার সংখ্যা পাওয়া যায়নি। লগইন করুন অথবা রিফ্রেশ করে আবার দেখুন।')
              : tr('No saved drafts yet. Use Save Draft during a payment to continue it later.', 'এখনও সংরক্ষিত খসড়া নেই। পরে চালু করতে পেমেন্টের সময় খসড়া সংরক্ষণ করুন।')}
          </p>
        ) : undefined
      }
      followups={{
        containerAriaLabel: tr('Follow-ups', 'পরবর্তী করণীয়'),
        title: tr('Follow-ups', 'পরবর্তী করণীয়'),
        tabGroupAriaLabel: tr('Follow-up type', 'পরবর্তী করণীয়ের ধরন'),
        activeTab: followupTab,
        onSelectTab: onSelectFollowupTab,
        draftsLabel: tr('Drafts', 'খসড়া'),
        draftsCount: savedDraftCount === null ? '—' : savedDraftCount,
        draftsControlsId: 'taxpayer-dashboard-draft-section',
        requestsLabel: tr('Requests', 'আবেদন'),
        requestsCount: correctionRequestCount === null ? '—' : correctionRequestCount,
        requestsControlsId: 'dashboard-correction-requests',
        children: (
          <>
            <div className="taxpay-bento-drafts" id="taxpayer-dashboard-draft-section" tabIndex={-1} hidden={followupTab !== 'drafts'}>
              {onResumePaymentDraft ? (
                <DashboardPaymentDrafts
                  language={language}
                  onResume={onResumePaymentDraft}
                  onCountChange={onSavedDraftCountChange}
                  onStartPayment={onOpenAllTaxPayments}
                />
              ) : (
                <div
                  id="dashboard-payment-drafts"
                  tabIndex={-1}
                  data-testid="dashboard-payment-drafts"
                  className={STORY_PANEL_CLASS}
                >
                  <DashboardEmptyState
                    icon="draft"
                    title={tr('No saved payment drafts', 'কোনো সংরক্ষিত খসড়া নেই')}
                    detail={tr('Draft actions are unavailable in this view.', 'এই দৃশ্যে খসড়ার কাজ পাওয়া যাচ্ছে না।')}
                  />
                </div>
              )}
            </div>
            <section
              id="dashboard-correction-requests"
              tabIndex={-1}
              className={`${STORY_PANEL_CLASS} taxpay-bento-corrections`}
              hidden={followupTab !== 'requests'}
              aria-labelledby="dashboard-correction-requests-title"
            >
              <div className="taxpay-unified-followups__empty">
                <h2 id="dashboard-correction-requests-title" className="text-base font-semibold text-taxpay-text">
                  {tr('Correction requests', 'সংশোধনের আবেদন')}
                </h2>
                {authorizedPreviewScenario && !localQaScenario ? (
                  <>
                    <p className="text-sm text-taxpay-muted">{tr('Correction requests from all assessment years.', 'সব করবর্ষের সংশোধনের আবেদন।')}</p>
                    {recordedCorrections.phase === 'loading' ? (
                      <p role="status" className="text-sm text-taxpay-muted">
                        {tr('Loading correction requests…', 'আবেদন লোড হচ্ছে…')}
                      </p>
                    ) : recordedCorrections.phase === 'error' ? (
                      <div role="alert" className="space-y-2 text-sm">
                        <p>{tr('Correction request history unavailable.', 'আবেদনের ইতিহাস পাওয়া যাচ্ছে না।')}</p>
                        <UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={recordedCorrections.retry}>
                          {tr('Retry', 'আবার চেষ্টা করুন')}
                        </UiButton>
                      </div>
                    ) : recordedCorrections.rows.length ? (
                      <ul data-testid="dashboard-recorded-corrections" className="w-full space-y-2">
                        {recordedCorrections.rows.slice(0, 3).map((request) => (
                          <li key={request.id} className="min-w-0 rounded-lg border border-taxpay-border p-3">
                            <p className="break-all text-sm font-semibold text-taxpay-text">{request.originalReference}</p>
                            <p className="text-sm text-taxpay-muted">
                              {previewCorrectionStatus(request, language)} · {request.currentAY} → {request.proposedAY}
                            </p>
                            <p className="break-words text-sm text-taxpay-text">{request.reason}</p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <DashboardEmptyState
                        icon="request"
                        title={tr('No correction requests yet', 'এখনো কোনো সংশোধনের আবেদন নেই')}
                        detail={tr('Open your requests to review their current status.', 'আবেদনগুলোর বর্তমান অবস্থা দেখতে আবেদন বিভাগে যান।')}
                      />
                    )}
                    <UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={() => onNavigate('corrections')}>
                      {tr('View requests', 'আবেদন দেখুন')}
                      <ArrowRight size={15} aria-hidden="true" />
                    </UiButton>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-taxpay-muted">
                      {overviewSource === 'example'
                        ? tr('Example requests and their displayed status.', 'উদাহরণভিত্তিক আবেদন ও প্রদর্শিত অবস্থা।')
                        : tr('Correction request status is not available for this session.', 'এই সেশনে সংশোধনের আবেদনের অবস্থা পাওয়া যাচ্ছে না।')}
                    </p>
                    {correctionRequests.length ? (
                      <ul data-testid="dashboard-correction-request-list" className="w-full space-y-2">
                        {correctionRequests.map((request) => (
                          <li key={request.id} className="min-w-0 rounded-lg border border-taxpay-border bg-white p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold text-taxpay-text">{request.title}</h3>
                              {renderStatusBadge(request.state)}
                            </div>
                            <p className="mt-1 text-sm text-taxpay-muted">
                              <time dateTime={request.date}>{formatStoryDate(request.date, bn)}</time>
                            </p>
                            <p className="mt-2 text-sm leading-5 text-taxpay-text">{request.detail}</p>
                            <UiButton
                              type="button"
                              variant="outline"
                              className="mt-2 text-sm inline-flex items-center gap-1.5"
                              onClick={() => onSelectRecord(request)}
                              aria-label={tr('View request details for ', 'আবেদনের বিস্তারিত: ') + request.title}
                            >
                              {tr('View details', 'বিস্তারিত দেখুন')}
                              <ArrowRight size={15} aria-hidden="true" />
                            </UiButton>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <DashboardEmptyState
                        icon="request"
                        title={tr('No correction requests yet', 'এখনো কোনো সংশোধনের আবেদন নেই')}
                        detail={
                          overviewSource === 'example'
                            ? tr('No example requests for this assessment year.', 'এই করবর্ষে কোনো উদাহরণভিত্তিক আবেদন নেই।')
                            : tr('Correction request status is not available for this session.', 'এই সেশনে সংশোধনের আবেদনের অবস্থা পাওয়া যাচ্ছে না।')
                        }
                      />
                    )}
                  </>
                )}
              </div>
            </section>
          </>
        ),
      }}
      journeySlot={
        <DashboardJourneySectionShell
          panelClassName={STORY_PANEL_CLASS}
          wrapperClassName="taxpay-bento-recent"
          titleId="taxpayer-recent-activity-title"
          title={tr('My tax journey', 'আমার কর যাত্রা')}
          headerAction={
            <UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={() => onNavigate('history')}>
              {tr('View all activity', 'সব কার্যক্রম দেখুন')} <ArrowRight size={15} aria-hidden="true" />
            </UiButton>
          }
          subtitle={
            <p className="mt-1 text-sm text-taxpay-muted">
              {overviewSource === 'example'
                ? tr('Example payer-initiated activity', 'উদাহরণভিত্তিক পরিশোধকারীর কার্যক্রম')
                : tr('Saved session payment activity', 'সংরক্ষিত সেশন পেমেন্ট কার্যক্রম')}{' '}
              · {tr('Assessment year', 'করবর্ষ')}: {year}
            </p>
          }
        >
          {overviewCompletedRows.length > 0 ? (
            <ol className="taxpay-unified-timeline" aria-label={tr('Latest transactions in selected year', 'নির্বাচিত করবর্ষের সাম্প্রতিক লেনদেন')}>
              {[...overviewCompletedRows]
                .sort(compareNewestFirst)
                .slice(0, 5)
                .map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.title}</strong>
                      <p>
                        <time dateTime={item.date}>{formatStoryDate(item.date, bn)}</time> · {tr(...STORY_KIND_LABELS[item.kind])}
                      </p>
                    </div>
                    <strong className="tabular-nums">{formatStoryAmount(item.amount, bn)}</strong>
                    {overviewSource === 'recorded' && <div>{renderStatusBadge(item.state)}</div>}
                    <div className="flex flex-wrap items-center gap-2">
                      <UiButton
                        type="button"
                        variant="quiet"
                        className="taxpay-unified-text-link !min-h-0 !p-0 text-sm"
                        onClick={() => onSelectRecord(item)}
                        aria-label={tr('Details for ', 'বিস্তারিত: ') + item.title}
                      >
                        {tr('Details', 'বিস্তারিত')}
                      </UiButton>
                      {item.sql?.reuse && (
                        <UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={() => onPayAgain(item)}>
                          {tr('Pay again', 'আবার পরিশোধ')}
                        </UiButton>
                      )}
                    </div>
                  </li>
                ))}
            </ol>
          ) : null}
          {!overviewCompletedRows.length && !(overviewSource === 'recorded' && (sqlLoadError || sqlLoading)) && (
            <DashboardEmptyState
              icon="journey"
              title={tr('Your tax journey is empty', 'আপনার কর যাত্রা ফাঁকা')}
              detail={tr('No completed payment activity for the selected assessment year.', 'নির্বাচিত করবর্ষে সম্পন্ন পেমেন্ট নেই।')}
            />
          )}
          {overviewSource === 'recorded' && sqlLoading && (
            <p role="status" className="mt-2 text-sm text-taxpay-muted">
              {tr('Loading payment records…', 'পেমেন্ট রেকর্ড লোড হচ্ছে…')}
            </p>
          )}
          {overviewSource === 'recorded' && sqlLoadError && (
            <p role="alert" className="mt-2 text-sm text-taxpay-error">
              {tr(
                'Account-linked payment records could not be loaded. No example activity is included in this overview.',
                'অ্যাকাউন্টের পেমেন্ট রেকর্ড লোড হয়নি। এই বিবরণে কোনো নমুনা কার্যক্রম যুক্ত করা হয়নি।',
              )}
            </p>
          )}
        </DashboardJourneySectionShell>
      }
      analyticsSlot={
        <BentoPaymentAnalytics
          records={dashboardChartRecords}
          people={savedTagPeople}
          year={year}
          ownerTin={DEMO_USERS.user1.tin}
          language={language}
          loadState={overviewSource === 'recorded' ? (sqlLoadError ? 'error' : sqlLoading ? 'loading' : 'ready') : 'ready'}
          sourceLoadError={overviewSource === 'recorded' && sqlLoadError}
          allowExamples={localQaScenario}
          previewOnlyExamples={false}
          selectedSource={overviewSource}
          onSourceChange={(source) => {
            if (localQaScenario) onSelectOverviewSource(source);
          }}
          onManageBeneficiaries={() => onNavigate('beneficiaries')}
          onOpenBeneficiary={(tin) =>
            onNavigate('beneficiaries', {
              openBeneficiaryTin: tin,
              returnTo: 'taxpayer_home',
            })
          }
          onOpenHistory={(tag, service, recipientTin) =>
            onNavigate('history', {
              dashboardSource: overviewSource,
              dashboardOnlyCompleted: true,
              dashboardYear: year,
              ...(tag ? { dashboardTagFilter: tag } : {}),
              ...(service && service !== 'all' ? { dashboardService: service } : {}),
              ...(recipientTin ? { dashboardRecipientTin: recipientTin } : {}),
            })
          }
        />
      }
    />
  );
};

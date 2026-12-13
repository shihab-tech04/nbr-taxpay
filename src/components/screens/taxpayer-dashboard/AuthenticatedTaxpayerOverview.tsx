import React from 'react';
import { ArrowRight, FileCheck2, RefreshCcw } from 'lucide-react';
import type { AccountActivityOverviewSnapshot } from '../AccountActivitySummary';
import { BentoPaymentAnalytics } from '../BentoPaymentAnalytics';
import { formatDashboardChartMoney } from '../dashboardBentoAnalytics';
import { DashboardPaymentDrafts } from '../DashboardPaymentDrafts';
import {
  DashboardEmptyState,
  DashboardJourneySectionShell,
  SharedTaxpayerOverview,
} from '../DashboardSharedComposition';
import type { PaymentFormDraft } from '../../../services/accountPaymentFormDrafts';
import { UiButton } from '../../ui/Controls';
import { formatUiDateOnly } from '../../../utils/timeFormat';
import type { Language } from '../../../types/tax';
import { buildAuthenticatedOverviewModel } from './authenticatedOverviewProjection';

const CARD_CLASS = 'min-w-0 rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5';

export interface AuthenticatedTaxpayerOverviewProps {
  snapshot: AccountActivityOverviewSnapshot;
  language: Language;
  visibleName: string;
  followupTab: 'drafts' | 'requests';
  onSelectFollowupTab: (tab: 'drafts' | 'requests') => void;
  onNavigate: (route: string, params?: Record<string, unknown>) => void;
  onOpenAllTaxPayments: () => void;
  onFocusSavedDrafts: () => void;
  onFocusCorrectionRequests: () => void;
  onResumePaymentDraft?: (draft: PaymentFormDraft) => void;
}

export const AuthenticatedTaxpayerOverview: React.FC<AuthenticatedTaxpayerOverviewProps> = ({
  snapshot,
  language,
  visibleName,
  followupTab,
  onSelectFollowupTab,
  onNavigate,
  onOpenAllTaxPayments,
  onFocusSavedDrafts,
  onFocusCorrectionRequests,
  onResumePaymentDraft,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);
  const {
    ownerTin,
    linked,
    overviewMode,
    heroTotalMinor,
    heroServices,
    chartRecords,
    hasPayerData,
    heroStatusText,
    journeyItems,
  } = buildAuthenticatedOverviewModel(snapshot, language, visibleName);

  return (
    <SharedTaxpayerOverview
      gridTestId="taxpayer-overview-bento"
      gridAttributes={{
        'data-drafts-empty': snapshot.draftCount === 0 ? 'true' : 'false',
        'data-dashboard-empty': heroTotalMinor === 0n ? 'true' : 'false',
      }}
      summaryPanelClassName={CARD_CLASS}
      heroAriaLabel={tr('Payment and request summary', 'পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
      heroEyebrow={
        <>
          <FileCheck2 size={17} aria-hidden="true" />
          {overviewMode === 'recipient'
            ? tr('RECEIVED ALLOCATION', 'প্রাপ্ত বরাদ্দ')
            : tr('PAYMENT ACTIVITY', 'পেমেন্ট কার্যক্রম')}{' '}
          · {snapshot.selectedYearLong}
        </>
      }
      heroHeading={tr('Payments at a glance', 'এক নজরে আপনার পেমেন্ট')}
      sourceIndicator={tr(
        'Application payment activity — not confirmed tax credits',
        'অ্যাপের পেমেন্ট কার্যক্রম — নিশ্চিত কর ক্রেডিট নয়',
      )}
      heroTotal={
        linked && heroTotalMinor > 0n
          ? formatDashboardChartMoney(heroTotalMinor, language)
          : '—'
      }
      heroStatusRole={snapshot.phase === 'error' ? 'alert' : 'status'}
      heroStatusText={heroStatusText}
      heroReceivedSummary={
        linked && snapshot.receivedTotalMinor > 0n ? (
          <p className="mt-1 text-sm tabular-nums opacity-95">
            {tr('Paid on your behalf', 'আপনার পক্ষে পরিশোধিত')}:{' '}
            {formatDashboardChartMoney(snapshot.receivedTotalMinor, language)} (
            {snapshot.receivedCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')})
          </p>
        ) : undefined
      }
      heroTotalMinorForChart={linked ? heroTotalMinor : 0n}
      heroServices={heroServices}
      heroChartAriaLabel={tr('Largest payment service share', 'সর্বোচ্চ সেবার অংশ')}
      heroChartLegendAriaLabel={tr('Payment service amounts', 'পেমেন্টের ধরন অনুযায়ী পরিমাণ')}
      heroLargestShareLabel={tr('Largest share', 'সর্বোচ্চ অংশ')}
      heroAction={
        <UiButton
          type="button"
          variant="outline"
          className="taxpay-overview-feature__action"
          onClick={() => (heroTotalMinor > 0n ? onNavigate('history', { dashboardYear: snapshot.selectedYear }) : onOpenAllTaxPayments())}
        >
          {heroTotalMinor > 0n
            ? tr('View payment history', 'পেমেন্ট ইতিহাস দেখুন')
            : tr('Make your first payment', 'প্রথম পেমেন্ট করুন')}
          <ArrowRight size={16} aria-hidden="true" />
        </UiButton>
      }
      heroRetryAction={
        snapshot.phase === 'error' ? (
          <UiButton
            type="button"
            variant="outline"
            data-testid="dashboard-retry-button"
            className="taxpay-overview-feature__action"
            onClick={snapshot.refresh}
          >
            <RefreshCcw size={16} aria-hidden="true" />
            {tr('Retry', 'আবার চেষ্টা করুন')}
          </UiButton>
        ) : undefined
      }
      metricsAriaLabel={tr('Payment and request summary', 'পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
      metrics={[
        {
          key: 'completed',
          label: tr('Completed payments', 'সম্পন্ন পেমেন্ট'),
          value:
            snapshot.phase === 'linked' && snapshot.completedCount !== null
              ? snapshot.completedCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
              : '—',
          onClick: () => onNavigate('history', { dashboardYear: snapshot.selectedYear }),
        },
        {
          key: 'drafts',
          label: tr('Saved drafts', 'সংরক্ষিত খসড়া'),
          value:
            snapshot.countsPhase === 'ready' && snapshot.draftCount !== null
              ? snapshot.draftCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
              : '—',
          onClick: onFocusSavedDrafts,
        },
        {
          key: 'requests',
          label: tr('Correction requests', 'সংশোধনের আবেদন'),
          value:
            snapshot.countsPhase === 'ready' && snapshot.correctionCount !== null
              ? snapshot.correctionCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
              : '—',
          onClick: onFocusCorrectionRequests,
        },
      ]}
      followups={{
        containerAriaLabel: tr('Follow-ups', 'পরবর্তী করণীয়'),
        title: tr('Follow-ups', 'পরবর্তী করণীয়'),
        tabGroupAriaLabel: tr('Follow-up type', 'পরবর্তী করণীয়ের ধরন'),
        activeTab: followupTab,
        onSelectTab: onSelectFollowupTab,
        draftsLabel: tr('Drafts', 'খসড়া'),
        draftsCount:
          snapshot.countsPhase === 'ready' && snapshot.draftCount !== null
            ? snapshot.draftCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
            : '—',
        draftsControlsId: 'taxpayer-dashboard-draft-section',
        requestsLabel: tr('Requests', 'আবেদন'),
        requestsCount:
          snapshot.countsPhase === 'ready' && snapshot.correctionCount !== null
            ? snapshot.correctionCount.toLocaleString(bn ? 'bn-BD' : 'en-BD')
            : '—',
        requestsControlsId: 'taxpayer-dashboard-requests-panel',
        children: (
          <>
            <div
              className="taxpay-bento-drafts"
              id="taxpayer-dashboard-draft-section"
              tabIndex={-1}
              hidden={followupTab !== 'drafts'}
            >
              {onResumePaymentDraft ? (
                <DashboardPaymentDrafts
                  language={language}
                  onResume={onResumePaymentDraft}
                  onStartPayment={onOpenAllTaxPayments}
                />
              ) : (
                <DashboardEmptyState
                  icon="draft"
                  title={tr('No saved payment drafts', 'কোনো সংরক্ষিত খসড়া নেই')}
                  detail={tr(
                    'Draft actions are unavailable in this view.',
                    'এই দৃশ্যে খসড়ার কাজ পাওয়া যাচ্ছে না।',
                  )}
                />
              )}
            </div>
            <section
              id="taxpayer-dashboard-requests-panel"
              tabIndex={-1}
              hidden={followupTab !== 'requests'}
              className={CARD_CLASS + ' taxpay-bento-corrections'}
              aria-labelledby="taxpayer-dashboard-requests-summary-title"
            >
              <div className="taxpay-unified-followups__empty">
                <h3
                  id="taxpayer-dashboard-requests-summary-title"
                  className="text-base font-semibold text-taxpay-text"
                >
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
                    : tr(
                        'Review or submit private correction inquiries below.',
                        'নিচের তালিকায় ব্যক্তিগত সংশোধনের অনুসন্ধান দেখুন বা জমা দিন।',
                      )}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <UiButton
                    type="button"
                    variant="quiet"
                    className="taxpay-unified-text-link !min-h-0 !p-0 text-sm"
                    onClick={onFocusCorrectionRequests}
                  >
                    {tr('Jump to correction register', 'সংশোধনের তালিকায় যান')}{' '}
                    <ArrowRight size={15} aria-hidden="true" />
                  </UiButton>
                  <UiButton
                    type="button"
                    variant="quiet"
                    className="taxpay-unified-text-link !min-h-0 !p-0 text-sm"
                    onClick={() => onNavigate('corrections')}
                  >
                    {tr('Open corrections page', 'সংশোধন পাতা খুলুন')}{' '}
                    <ArrowRight size={15} aria-hidden="true" />
                  </UiButton>
                </div>
              </div>
            </section>
          </>
        ),
      }}
      analyticsSlot={
        <BentoPaymentAnalytics
          records={chartRecords}
          people={snapshot.people.map((p) => ({
            tin: p.tin,
            tag: p.tag,
            relationship: p.relationship,
            display_name: p.display_name,
          }))}
          year={snapshot.selectedYearLong}
          ownerTin={ownerTin}
          language={language}
          loadState={
            snapshot.phase === 'error'
              ? 'error'
              : snapshot.phase === 'loading'
                ? 'loading'
                : 'ready'
          }
          hasReceivedOnly={
            linked && snapshot.payerTotalMinor === 0n && snapshot.receivedTotalMinor > 0n
          }
          sourceLoadError={snapshot.phase === 'error'}
          allowExamples={false}
          previewOnlyExamples={false}
          zeroAsDash={!hasPayerData}
          onRetry={snapshot.refresh}
          onManageBeneficiaries={() => onNavigate('beneficiaries')}
          onOpenBeneficiary={(tin) =>
            onNavigate('beneficiaries', { openBeneficiaryTin: tin, returnTo: 'taxpayer_home' })
          }
          onOpenHistory={(tag, service, recipientTin) =>
            onNavigate('history', {
              ...(tag ? { dashboardTagFilter: tag } : {}),
              ...(service && service !== 'all' ? { dashboardService: service } : {}),
              ...(recipientTin ? { dashboardRecipientTin: recipientTin } : {}),
              ...(snapshot.selectedYear ? { dashboardYear: snapshot.selectedYear } : {}),
            })
          }
        />
      }
      journeySlot={
        <DashboardJourneySectionShell
          panelClassName={CARD_CLASS}
          wrapperClassName="taxpay-bento-recent"
          titleId="taxpayer-recent-activity-title"
          title={tr('My tax journey', 'আমার কর যাত্রা')}
          headerAction={
            journeyItems.length > 0 ? (
              <UiButton
                type="button"
                variant="quiet"
                className="taxpay-unified-text-link !min-h-0 !p-0 text-sm"
                onClick={() => onNavigate('history', { dashboardYear: snapshot.selectedYear })}
              >
                {tr('View all activity', 'সব কার্যক্রম দেখুন')}{' '}
                <ArrowRight size={15} aria-hidden="true" />
              </UiButton>
            ) : undefined
          }
        >
          {journeyItems.length > 0 ? (
            <ol className="taxpay-unified-timeline">
              {[...journeyItems]
                .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
                .slice(0, 5)
                .map((tx) => {
                  const minor =
                    overviewMode === 'recipient'
                      ? BigInt(
                          tx.allocations
                            .filter((a) => a.beneficiary === snapshot.profileId)
                            .reduce((s, a) => s + a.amountMinor, 0),
                        )
                      : BigInt(tx.amountMinor);
                  return (
                    <li key={tx.transactionId}>
                      <div>
                        <strong>
                          {tx.payer === snapshot.profileId
                            ? tr('Recorded payment', 'নথিভুক্ত পেমেন্ট')
                            : tr('Paid on your behalf', 'আপনার পক্ষে পরিশোধিত')}
                        </strong>
                        <p>{formatUiDateOnly(tx.createdAt, language, { timeZone: 'UTC' })}</p>
                      </div>
                      <strong className="tabular-nums">
                        {formatDashboardChartMoney(minor, language)}
                      </strong>
                      <UiButton
                        type="button"
                        variant="quiet"
                        className="taxpay-unified-text-link !min-h-0 !p-0 text-sm"
                        onClick={() => onNavigate('history', { dashboardYear: snapshot.selectedYear })}
                      >
                        {tr('Open payment history', 'পেমেন্টের ইতিহাস দেখুন')}
                      </UiButton>
                    </li>
                  );
                })}
            </ol>
          ) : (
            <DashboardEmptyState
              icon="journey"
              title={
                snapshot.phase === 'loading'
                  ? tr('Loading your tax journey…', 'আপনার কর যাত্রা লোড হচ্ছে…')
                  : snapshot.phase === 'error'
                    ? tr('Payment activity unavailable', 'পেমেন্ট কার্যক্রম পাওয়া যায়নি')
                    : tr('Your tax journey is empty', 'আপনার কর যাত্রা ফাঁকা')
              }
              detail={tr(
                'Completed payments for this assessment year will appear here.',
                'এই করবর্ষের সম্পন্ন পেমেন্টগুলো এখানে দেখা যাবে।',
              )}
            />
          )}
        </DashboardJourneySectionShell>
      }
    />
  );
};

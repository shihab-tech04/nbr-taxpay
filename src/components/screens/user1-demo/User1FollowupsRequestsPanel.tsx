import React from 'react';
import { ArrowRight } from 'lucide-react';
import { previewCorrectionStatus, type PreviewCorrectionRecord } from '../../../services/previewCorrections';
import type { Language } from '../../../types/tax';
import { UiButton } from '../../ui/Controls';
import { DashboardEmptyState } from '../DashboardSharedComposition';
import type { DashboardChartSource } from '../dashboardBentoAnalytics';
import { formatStoryDate, STORY_PANEL_CLASS, type StoryRecordItem, type StoryState } from './storyFixture';

export interface User1FollowupsRequestsPanelProps {
  language: Language;
  hidden: boolean;
  authorizedPreviewScenario: boolean;
  localQaScenario: boolean;
  overviewSource: DashboardChartSource;
  recordedCorrections: {
    phase: string;
    rows: readonly PreviewCorrectionRecord[];
    retry: () => void;
  };
  correctionRequests: readonly StoryRecordItem[];
  renderStatusBadge: (state: StoryState) => React.ReactNode;
  onSelectRecord: (item: StoryRecordItem) => void;
  onNavigateCorrections: () => void;
}

export const User1FollowupsRequestsPanel: React.FC<User1FollowupsRequestsPanelProps> = ({
  language,
  hidden,
  authorizedPreviewScenario,
  localQaScenario,
  overviewSource,
  recordedCorrections,
  correctionRequests,
  renderStatusBadge,
  onSelectRecord,
  onNavigateCorrections,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

  return (
    <section
      id="dashboard-correction-requests"
      tabIndex={-1}
      className={`${STORY_PANEL_CLASS} taxpay-bento-corrections`}
      hidden={hidden}
      aria-labelledby="dashboard-correction-requests-title"
    >
      <div className="taxpay-unified-followups__empty">
        <h3 id="dashboard-correction-requests-title" className="text-base font-semibold text-taxpay-text">
          {tr('Correction requests', 'সংশোধনের আবেদন')}
        </h3>
        {authorizedPreviewScenario && !localQaScenario ? (
          <>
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
            <UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={onNavigateCorrections}>
              {tr('View requests', 'আবেদন দেখুন')}
              <ArrowRight size={15} aria-hidden="true" />
            </UiButton>
          </>
        ) : correctionRequests.length ? (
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
      </div>
    </section>
  );
};

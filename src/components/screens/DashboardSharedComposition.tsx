import React from 'react';
import { Activity, CircleHelp, FileCheck2, FilePenLine, ReceiptText, Users } from 'lucide-react';

export interface DashboardSummaryMetricItem {
  key: 'completed' | 'drafts' | 'requests';
  label: string;
  value: React.ReactNode;
  sublabel?: React.ReactNode;
  note?: React.ReactNode;
  actionLabel?: React.ReactNode;
  ariaExpanded?: boolean;
  onClick: () => void;
}

export interface DashboardSummaryMetricStripProps {
  ariaLabel: string;
  items: readonly DashboardSummaryMetricItem[];
  iconSize?: number;
  variant?: 'bento' | 'cards';
  testId?: string;
  className?: string;
}

const METRIC_ICONS: Record<DashboardSummaryMetricItem['key'], React.FC<{ size?: number; 'aria-hidden'?: boolean }>> = {
  completed: FileCheck2,
  drafts: FilePenLine,
  requests: ReceiptText,
};

/**
 * Shared pure-presentation 3-metric overview summary strip consumed across
 * TaxpayerDashboard/AccountActivitySummary (real auth), User1DemoExperience,
 * and PreviewDashboardBento. Callers own all data projections, owner-isolation
 * checks, and click handlers.
 */
export const DashboardSummaryMetricStrip: React.FC<DashboardSummaryMetricStripProps> = ({
  ariaLabel,
  items,
  iconSize,
  variant = 'bento',
  testId,
  className,
}) => {
  if (variant === 'cards') {
    return (
      <div
        className={className ?? 'mt-4 grid gap-3 sm:grid-cols-3'}
        role="group"
        aria-label={ariaLabel}
        data-testid={testId}
        data-shared-dashboard-metrics="true"
        data-shared-dashboard-metrics-variant="cards"
      >
        {items.map((item) => {
          const Icon = METRIC_ICONS[item.key];
          return (
            <article
              key={item.key}
              className="flex min-w-0 flex-col rounded-xl border border-taxpay-border bg-slate-50 p-3"
            >
              <p className="inline-flex items-center gap-1.5 text-sm text-taxpay-muted">
                <Icon size={iconSize ?? 15} aria-hidden={true} />
                {item.label}
              </p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-taxpay-text">{item.value}</p>
              {item.note ? <p className="mt-1 text-xs text-taxpay-muted">{item.note}</p> : null}
              {item.actionLabel ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="mt-3 min-h-11 self-start rounded-lg border border-taxpay-border bg-white px-3 text-sm font-medium text-taxpay-primary"
                >
                  {item.actionLabel}
                </button>
              ) : null}
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={className ? `taxpay-bento-hero__status ${className}` : 'taxpay-bento-hero__status'}
      role="group"
      aria-label={ariaLabel}
      data-testid={testId}
      data-shared-dashboard-metrics="true"
      data-shared-dashboard-metrics-variant="bento"
    >
      {items.map((item) => {
        const Icon = METRIC_ICONS[item.key];
        return (
          <button
            key={item.key}
            type="button"
            className={`taxpay-summary-metric taxpay-summary-metric--${item.key}`}
            aria-expanded={item.ariaExpanded}
            onClick={item.onClick}
          >
            <span className="taxpay-summary-metric__label">
              <Icon size={iconSize} aria-hidden={true} />
              {item.label}
            </span>
            <strong className="tabular-nums">{item.value}</strong>
            {item.sublabel ? <small>{item.sublabel}</small> : null}
          </button>
        );
      })}
    </div>
  );
};

export interface DashboardFollowupsShellProps {
  title: string;
  tabGroupAriaLabel?: string;
  containerAriaLabel?: string;
  activeTab?: 'drafts' | 'requests';
  onSelectTab?: (tab: 'drafts' | 'requests') => void;
  draftsLabel?: string;
  draftsCount?: React.ReactNode;
  draftsControlsId?: string;
  requestsLabel?: string;
  requestsCount?: React.ReactNode;
  requestsControlsId?: string;
  variant?: 'unified' | 'bento' | 'stacked';
  children: React.ReactNode;
}

/**
 * Shared pure-presentation Follow-ups container consumed by real-auth
 * TaxpayerDashboard (stacked visible mode preserving direct anchor/focus
 * semantics), PreviewDashboardBento, and User1DemoExperience.
 */
export const DashboardFollowupsShell: React.FC<DashboardFollowupsShellProps> = ({
  title,
  tabGroupAriaLabel,
  containerAriaLabel,
  activeTab = 'drafts',
  onSelectTab,
  draftsLabel,
  draftsCount,
  draftsControlsId,
  requestsLabel,
  requestsCount,
  requestsControlsId,
  variant = 'bento',
  children,
}) => {
  if (variant === 'stacked') {
    return (
      <div
        className="space-y-4"
        aria-label={containerAriaLabel ?? title}
        data-shared-dashboard-followups="true"
        data-shared-dashboard-followups-variant="stacked"
      >
        {children}
      </div>
    );
  }

  const heading = (
    <div className={variant === 'unified' ? 'taxpay-unified-followups__heading' : 'taxpay-bento-tasks__heading'}>
      <h2>{title}</h2>
      {onSelectTab && draftsLabel && requestsLabel ? (
        <div className="taxpay-bento-tasks__tabs" role="group" aria-label={tabGroupAriaLabel}>
          <button
            type="button"
            aria-controls={draftsControlsId}
            aria-pressed={activeTab === 'drafts'}
            onClick={() => onSelectTab('drafts')}
          >
            {draftsLabel} <span>{draftsCount}</span>
          </button>
          <button
            type="button"
            aria-controls={requestsControlsId}
            aria-pressed={activeTab === 'requests'}
            onClick={() => onSelectTab('requests')}
          >
            {requestsLabel} <span>{requestsCount}</span>
          </button>
        </div>
      ) : null}
    </div>
  );

  if (variant === 'unified') {
    return (
      <div
        className="taxpay-bento-tasks"
        data-shared-dashboard-followups="true"
        data-shared-dashboard-followups-variant="unified"
      >
        <div className="taxpay-unified-followups">
          {heading}
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      className="taxpay-bento-tasks"
      aria-label={containerAriaLabel}
      data-shared-dashboard-followups="true"
      data-shared-dashboard-followups-variant="bento"
    >
      {heading}
      {children}
    </div>
  );
};

export interface DashboardJourneySectionShellProps {
  panelClassName: string;
  titleId: string;
  title: string;
  headingTag?: 'h2' | 'h3';
  titleClassName?: string;
  headerClassName?: string;
  headerSubtitle?: React.ReactNode;
  headerAction?: React.ReactNode;
  subtitle?: React.ReactNode;
  wrapperClassName?: string;
  sectionTestId?: string;
  ariaBusy?: boolean;
  children: React.ReactNode;
}

/**
 * Shared pure-presentation tax-journey / recent-activity section frame
 * consumed across AccountActivitySummary (real auth), PreviewDashboardBento,
 * and User1DemoExperience.
 */
export const DashboardJourneySectionShell: React.FC<DashboardJourneySectionShellProps> = ({
  panelClassName,
  titleId,
  title,
  headingTag = 'h2',
  titleClassName,
  headerClassName = 'taxpay-unified-journey-header',
  headerSubtitle,
  headerAction,
  subtitle,
  wrapperClassName = 'taxpay-bento-recent',
  sectionTestId,
  ariaBusy,
  children,
}) => {
  const Heading = headingTag;
  const section = (
    <section
      className={panelClassName}
      aria-labelledby={titleId}
      data-testid={sectionTestId}
      aria-busy={ariaBusy}
      data-shared-dashboard-journey={wrapperClassName ? undefined : 'true'}
    >
      <div className={headerClassName}>
        {headerSubtitle ? (
          <div>
            <Heading id={titleId} className={titleClassName}>
              {title}
            </Heading>
            {headerSubtitle}
          </div>
        ) : (
          <Heading id={titleId} className={titleClassName}>
            {title}
          </Heading>
        )}
        {headerAction}
      </div>
      {subtitle}
      {children}
    </section>
  );

  if (!wrapperClassName) {
    return section;
  }

  return (
    <div className={wrapperClassName} data-shared-dashboard-journey="true">
      {section}
    </div>
  );
};

export interface DashboardEmptyStateProps {
  icon: 'people' | 'journey' | 'draft' | 'request' | 'activity' | 'help';
  title?: string;
  detail: string;
  className?: string;
  testId?: string;
}

/**
 * Shared accessible empty-state card used across TaxpayerDashboard,
 * AccountActivitySummary, AuthenticatedDashboardPosition,
 * PreviewDashboardBento, and User1DemoExperience.
 */
export const DashboardEmptyState: React.FC<DashboardEmptyStateProps> = ({
  icon,
  title,
  detail,
  className,
  testId,
}) => (
  <div
    className={['taxpay-unified-empty', className].filter(Boolean).join(' ')}
    role="status"
    data-testid={testId}
    data-shared-dashboard-empty="true"
  >
    <span className="taxpay-unified-empty__icon" aria-hidden="true">
      {icon === 'people' ? (
        <Users size={24} />
      ) : icon === 'journey' ? (
        <FileCheck2 size={24} />
      ) : icon === 'draft' ? (
        <FilePenLine size={24} />
      ) : icon === 'request' ? (
        <ReceiptText size={24} />
      ) : icon === 'help' ? (
        <CircleHelp size={22} />
      ) : (
        <Activity size={24} />
      )}
    </span>
    {title ? <p className="taxpay-unified-empty__title">{title}</p> : null}
    <p className="taxpay-unified-empty__detail">{detail}</p>
  </div>
);

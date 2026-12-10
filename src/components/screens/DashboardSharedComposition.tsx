import React from 'react';
import { Activity, FileCheck2, FilePenLine, ReceiptText, Users } from 'lucide-react';

export interface DashboardSummaryMetricItem {
  key: 'completed' | 'drafts' | 'requests';
  label: string;
  value: React.ReactNode;
  sublabel?: React.ReactNode;
  ariaExpanded?: boolean;
  onClick: () => void;
}

export interface DashboardSummaryMetricStripProps {
  ariaLabel: string;
  items: readonly DashboardSummaryMetricItem[];
  iconSize?: number;
}

const METRIC_ICONS: Record<DashboardSummaryMetricItem['key'], React.FC<{ size?: number; 'aria-hidden'?: boolean }>> = {
  completed: FileCheck2,
  drafts: FilePenLine,
  requests: ReceiptText,
};

/**
 * Shared pure-presentation 3-metric overview summary strip consumed across
 * User1DemoExperience and PreviewDashboardBento. Callers own all data
 * projections, owner-isolation checks, and click handlers.
 */
export const DashboardSummaryMetricStrip: React.FC<DashboardSummaryMetricStripProps> = ({
  ariaLabel,
  items,
  iconSize,
}) => (
  <div
    className="taxpay-bento-hero__status"
    role="group"
    aria-label={ariaLabel}
    data-shared-dashboard-metrics="true"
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

export interface DashboardFollowupsShellProps {
  title: string;
  tabGroupAriaLabel: string;
  containerAriaLabel?: string;
  activeTab: 'drafts' | 'requests';
  onSelectTab: (tab: 'drafts' | 'requests') => void;
  draftsLabel: string;
  draftsCount: React.ReactNode;
  draftsControlsId?: string;
  requestsLabel: string;
  requestsCount: React.ReactNode;
  requestsControlsId?: string;
  variant?: 'unified' | 'bento';
  children: React.ReactNode;
}

/**
 * Shared pure-presentation Follow-ups header and Drafts/Requests switcher
 * consumed by PreviewDashboardBento and User1DemoExperience.
 */
export const DashboardFollowupsShell: React.FC<DashboardFollowupsShellProps> = ({
  title,
  tabGroupAriaLabel,
  containerAriaLabel,
  activeTab,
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
  const heading = (
    <div className={variant === 'unified' ? 'taxpay-unified-followups__heading' : 'taxpay-bento-tasks__heading'}>
      <h2>{title}</h2>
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
    </div>
  );

  if (variant === 'unified') {
    return (
      <div className="taxpay-bento-tasks" data-shared-dashboard-followups="true">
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
  titleClassName?: string;
  headerClassName?: string;
  headerAction?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared pure-presentation "My tax journey" section frame consumed across
 * PreviewDashboardBento and User1DemoExperience.
 */
export const DashboardJourneySectionShell: React.FC<DashboardJourneySectionShellProps> = ({
  panelClassName,
  titleId,
  title,
  titleClassName,
  headerClassName = 'taxpay-unified-journey-header',
  headerAction,
  subtitle,
  children,
}) => (
  <div className="taxpay-bento-recent" data-shared-dashboard-journey="true">
    <section className={panelClassName} aria-labelledby={titleId}>
      <div className={headerClassName}>
        <h2 id={titleId} className={titleClassName}>
          {title}
        </h2>
        {headerAction}
      </div>
      {subtitle}
      {children}
    </section>
  </div>
);

export interface DashboardEmptyStateProps {
  icon: 'people' | 'journey' | 'draft' | 'request' | 'activity';
  title: string;
  detail: string;
  className?: string;
}

/**
 * Shared accessible empty-state card used across PreviewDashboardBento,
 * User1DemoExperience, and TaxpayerDashboard.
 */
export const DashboardEmptyState: React.FC<DashboardEmptyStateProps> = ({
  icon,
  title,
  detail,
  className,
}) => (
  <div
    className={['taxpay-unified-empty', className].filter(Boolean).join(' ')}
    role="status"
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
      ) : (
        <Activity size={24} />
      )}
    </span>
    <p className="taxpay-unified-empty__title">{title}</p>
    <p className="taxpay-unified-empty__detail">{detail}</p>
  </div>
);

import React from 'react';
import { Activity, CircleHelp, FileCheck2, FilePenLine, ReceiptText, Users } from 'lucide-react';
import { UiButton } from '../ui/Controls';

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
              className="flex min-w-0 flex-col rounded-xl border border-taxpay-border bg-taxpay-surface-subtle p-3"
            >
              <p className="inline-flex items-center gap-1.5 text-sm text-taxpay-muted">
                <Icon size={iconSize ?? 15} aria-hidden={true} />
                {item.label}
              </p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-taxpay-text">{item.value}</p>
              {item.note ? <p className="mt-1 text-sm text-taxpay-muted">{item.note}</p> : null}
              {item.actionLabel ? (
                <UiButton
                  variant="outline"
                  onClick={item.onClick}
                  className="mt-3 self-start !px-3 text-sm font-medium"
                >
                  {item.actionLabel}
                </UiButton>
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

export interface SharedDashboardServiceSlice {
  key: string;
  label: string;
  amountMinor: bigint;
  formattedAmount: string;
}

/** Sort positive service totals descending, keep up to `maxPrimary` slices, and
 * roll any remaining categories into an `OTHER_CATEGORIES` slice so the hero
 * donut breakdown always reconciles to 100% of the overview total. */
export function buildHeroServiceSlices(
  entries: readonly { key: string; label: string; amountMinor: bigint }[],
  language: 'en' | 'bn',
  formatAmount: (minor: bigint, language: 'en' | 'bn') => string,
  maxPrimary = 3,
): SharedDashboardServiceSlice[] {
  const sorted = entries
    .filter((entry) => entry.amountMinor > 0n)
    .sort((a, b) => (a.amountMinor > b.amountMinor ? -1 : a.amountMinor < b.amountMinor ? 1 : 0));
  const slices: SharedDashboardServiceSlice[] = sorted.slice(0, maxPrimary).map((entry) => ({
    key: entry.key,
    label: entry.label,
    amountMinor: entry.amountMinor,
    formattedAmount: formatAmount(entry.amountMinor, language),
  }));
  if (sorted.length > maxPrimary) {
    const restMinor = sorted.slice(maxPrimary).reduce((sum, entry) => sum + entry.amountMinor, 0n);
    if (restMinor > 0n) {
      slices.push({
        key: 'OTHER_CATEGORIES',
        label: language === 'bn' ? 'অন্যান্য খাত' : 'Other categories',
        amountMinor: restMinor,
        formattedAmount: formatAmount(restMinor, language),
      });
    }
  }
  return slices;
}

export interface SharedTaxpayerOverviewProps {
  headerSlot?: React.ReactNode;
  gridTestId?: string;
  gridAttributes?: {
    'data-drafts-empty'?: 'true' | 'false';
    'data-dashboard-empty'?: 'true' | 'false';
  };
  summaryPanelClassName?: string;
  heroAriaLabel: string;
  heroEyebrow: React.ReactNode;
  heroHeading: string;
  heroHiddenSubheading?: string;
  sourceIndicator?: React.ReactNode;
  heroTotal: React.ReactNode;
  heroStatusRole?: 'status' | 'alert';
  heroStatusText: React.ReactNode;
  heroReceivedSummary?: React.ReactNode;
  heroTotalMinorForChart?: bigint;
  heroServices?: readonly SharedDashboardServiceSlice[];
  heroChartAriaLabel?: string;
  heroChartLegendAriaLabel?: string;
  heroLargestShareLabel?: string;
  heroAction: React.ReactNode;
  heroRetryAction?: React.ReactNode;
  metricsAriaLabel: string;
  metricsIconSize?: number;
  metrics: readonly DashboardSummaryMetricItem[];
  summaryFooterSlot?: React.ReactNode;
  followups: Omit<DashboardFollowupsShellProps, 'variant'>;
  analyticsSlot: React.ReactNode;
  journeySlot: React.ReactNode;
  afterGridSlot?: React.ReactNode;
}

function sharePercent(part: bigint, total: bigint): number {
  if (total <= 0n || part <= 0n) return 0;
  return Number((part * 10000n) / total) / 100;
}

/**
 * Single authoritative taxpayer dashboard overview composition shared across
 * User1DemoExperience, PreviewDashboardBento (User2/User30), and Real-Auth
 * TaxpayerDashboard. Callers pass owner-scoped projections and handlers.
 */
export const SharedTaxpayerOverview: React.FC<SharedTaxpayerOverviewProps> = ({
  headerSlot,
  gridTestId = 'taxpayer-overview-bento',
  gridAttributes,
  summaryPanelClassName = 'min-w-0 rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5',
  heroAriaLabel,
  heroEyebrow,
  heroHeading,
  heroHiddenSubheading,
  sourceIndicator,
  heroTotal,
  heroStatusRole,
  heroStatusText,
  heroReceivedSummary,
  heroTotalMinorForChart = 0n,
  heroServices = [],
  heroChartAriaLabel,
  heroChartLegendAriaLabel,
  heroLargestShareLabel = 'Largest share',
  heroAction,
  heroRetryAction,
  metricsAriaLabel,
  metricsIconSize,
  metrics,
  summaryFooterSlot,
  followups,
  analyticsSlot,
  journeySlot,
  afterGridSlot,
}) => {
  const showChart = heroTotalMinorForChart > 0n && heroServices.length > 0;
  const largestPercent = showChart
    ? sharePercent(heroServices[0].amountMinor, heroTotalMinorForChart)
    : 0;

  return (
    <>
      {headerSlot}
      <div
        className="taxpay-bento-grid"
        data-testid={gridTestId}
        data-shared-dashboard="true"
        data-drafts-empty={gridAttributes?.['data-drafts-empty']}
        data-dashboard-empty={gridAttributes?.['data-dashboard-empty']}
      >
        <div className="taxpay-bento-request-row">
          <section
            className={`${summaryPanelClassName} taxpay-bento-hero taxpay-bento-summary`}
            aria-label={heroAriaLabel}
          >
            <div className="taxpay-overview-feature">
              <p className="taxpay-overview-feature__eyebrow">{heroEyebrow}</p>
              <h2>{heroHeading}</h2>
              {heroHiddenSubheading ? <h3 className="sr-only">{heroHiddenSubheading}</h3> : null}
              {sourceIndicator ? (
                <p className="taxpay-overview-feature__source" data-testid="dashboard-source-indicator">
                  {sourceIndicator}
                </p>
              ) : null}
              <div className="taxpay-overview-feature__main">
                <div className="taxpay-overview-feature__amount">
                  <strong className="tabular-nums" data-testid="dashboard-overview-total">
                    {heroTotal}
                  </strong>
                  <p role={heroStatusRole}>{heroStatusText}</p>
                  {heroReceivedSummary}
                </div>
                {showChart ? (
                  <div className="taxpay-overview-feature__chart">
                    <svg
                      viewBox="0 0 140 140"
                      className="taxpay-overview-feature__donut"
                      role="img"
                      aria-label={heroChartAriaLabel}
                    >
                      <circle
                        cx="70"
                        cy="70"
                        r="56"
                        pathLength="100"
                        strokeWidth="14"
                        fill="none"
                        stroke="rgba(255,255,255,.23)"
                      />
                      {heroServices.map((item, index) => {
                        const share = sharePercent(item.amountMinor, heroTotalMinorForChart);
                        const previous = heroServices
                          .slice(0, index)
                          .reduce(
                            (sum, row) => sum + sharePercent(row.amountMinor, heroTotalMinorForChart),
                            0,
                          );
                        return (
                          <circle
                            key={item.key}
                            cx="70"
                            cy="70"
                            r="56"
                            pathLength="100"
                            className={`taxpay-overview-feature__slice taxpay-overview-feature__slice--${index}`}
                            strokeWidth="14"
                            fill="none"
                            strokeDasharray={`${share} ${100 - share}`}
                            strokeDashoffset={-previous}
                            transform="rotate(-90 70 70)"
                          />
                        );
                      })}
                      <text x="70" y="68" fill="var(--citizen-surface)" textAnchor="middle" fontSize="17" fontWeight="700">
                        {largestPercent}%
                      </text>
                      <text x="70" y="85" fill="rgba(255,255,255,0.9)" textAnchor="middle" fontSize="10.5" fontWeight="500">
                        {heroLargestShareLabel}
                      </text>
                    </svg>
                    <div
                      className="taxpay-overview-feature__services"
                      aria-label={heroChartLegendAriaLabel}
                    >
                      {heroServices.map((item, index) => (
                        <div key={item.key} className="taxpay-overview-feature__service">
                          <span
                            className={`taxpay-overview-feature__legend-dot taxpay-overview-feature__legend-dot--${index}`}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                          <strong className="tabular-nums">{item.formattedAmount}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
              {heroRetryAction ? (
                <div className="flex flex-wrap items-center gap-2">
                  {heroAction}
                  {heroRetryAction}
                </div>
              ) : (
                heroAction
              )}
            </div>
            <DashboardSummaryMetricStrip
              ariaLabel={metricsAriaLabel}
              iconSize={metricsIconSize}
              items={metrics}
            />
            {summaryFooterSlot}
          </section>
          <DashboardFollowupsShell variant="bento" {...followups} />
        </div>
        {journeySlot}
        {analyticsSlot}
      </div>
      {afterGridSlot}
    </>
  );
};


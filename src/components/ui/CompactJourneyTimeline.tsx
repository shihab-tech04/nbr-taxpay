import React from 'react';
import { UiButton } from './Controls';

export interface CompactJourneyTimelineItem {
  key: string;
  title: string;
  subtitle: React.ReactNode;
  amount: string;
  badge?: React.ReactNode;
  dataRole?: string;
  primaryActionLabel?: string;
  primaryActionAriaLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export interface CompactJourneyTimelineProps {
  items: readonly CompactJourneyTimelineItem[];
  ariaLabel?: string;
}

/**
 * Reusable compact dashboard recent-activity list sharing the unified
 * `.taxpay-unified-timeline` presentation across real auth and preview dashboards.
 */
export const CompactJourneyTimeline: React.FC<CompactJourneyTimelineProps> = ({
  items,
  ariaLabel,
}) => {
  if (items.length === 0) return null;

  return (
    <ol className="taxpay-unified-timeline" aria-label={ariaLabel}>
      {items.map((item) => (
        <li key={item.key} data-journey-role={item.dataRole}>
          <div>
            <strong>{item.title}</strong>
            <p>{item.subtitle}</p>
          </div>
          <strong className="tabular-nums">{item.amount}</strong>
          {item.badge ? <div>{item.badge}</div> : null}
          {item.onPrimaryAction || item.onSecondaryAction ? (
            <div className="flex flex-wrap items-center gap-2">
              {item.onPrimaryAction && item.primaryActionLabel ? (
                <UiButton
                  type="button"
                  variant="quiet"
                  className="taxpay-unified-text-link !min-h-0 !p-0 text-sm"
                  onClick={item.onPrimaryAction}
                  aria-label={item.primaryActionAriaLabel}
                >
                  {item.primaryActionLabel}
                </UiButton>
              ) : null}
              {item.onSecondaryAction && item.secondaryActionLabel ? (
                <UiButton
                  type="button"
                  variant="quiet"
                  className="taxpay-unified-text-link !min-h-0 !p-0 text-sm"
                  onClick={item.onSecondaryAction}
                >
                  {item.secondaryActionLabel}
                </UiButton>
              ) : null}
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
};

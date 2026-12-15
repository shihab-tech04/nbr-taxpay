import React from 'react';
import { CalendarDays } from 'lucide-react';

export type PaymentTimelineTone = 'positive' | 'pending' | 'attention';

export interface PaymentTimelineEntry {
  key: string;
  title: string;
  assessmentYear?: string;
  dateLabel: string;
  dateTime?: string;
  reference?: string;
  amount: string;
  statusLabel?: string;
  statusTone?: PaymentTimelineTone;
  onClick?: () => void;
  ariaLabel?: string;
}

export interface PaymentTimelineGroup {
  key: string;
  title: string;
  summary?: string;
  entries: readonly PaymentTimelineEntry[];
}

export interface PaymentTimelineProps {
  groups: readonly PaymentTimelineGroup[];
  listTestId?: string;
  ariaLabel?: string;
}

const TONE_CLASS: Record<PaymentTimelineTone, string> = {
  positive: 'taxpay-status-badge taxpay-status-badge--positive',
  pending: 'taxpay-status-badge taxpay-status-badge--pending',
  attention: 'taxpay-status-badge taxpay-status-badge--attention',
};

/**
 * Reusable chronological payment timeline with grouped year headers,
 * vertical rail indicators, and full-card interactive items.
 */
export const PaymentTimeline: React.FC<PaymentTimelineProps> = ({
  groups,
  listTestId,
  ariaLabel,
}) => {
  if (groups.length === 0) return null;

  return (
    <div className="space-y-6" aria-label={ariaLabel}>
      {groups.map((group) => (
        <section key={group.key} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5eaf0] pb-2.5">
            <h3 className="text-[15px] font-semibold text-[#0f172a]">{group.title}</h3>
            {group.summary && (
              <span className="text-[14px] font-normal tabular-nums text-[#526071]">
                {group.summary}
              </span>
            )}
          </div>

          <ol
            className="relative ms-2.5 space-y-3 border-s-2 border-[#dbe4f0] ps-6"
            data-testid={listTestId}
          >
            {group.entries.map((entry) => {
              const cardContent = (
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-4">
                    <span className="min-w-0 text-[15px] font-semibold leading-snug text-[#0f172a] transition-colors duration-200 ease-in-out group-hover:text-[#1e40af]">
                      {entry.title}
                    </span>
                    <span className="shrink-0 text-[16px] font-semibold tabular-nums text-[#0f172a]">
                      {entry.amount}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px]">
                    {entry.assessmentYear && (
                      <span className="font-semibold text-[#1e293b]">{entry.assessmentYear}</span>
                    )}
                    <span className="inline-flex items-center gap-1.5 text-[#5f6b7a]">
                      <CalendarDays size={14} aria-hidden="true" className="shrink-0" />
                      {entry.dateTime ? (
                        <time dateTime={entry.dateTime}>{entry.dateLabel}</time>
                      ) : (
                        <span>{entry.dateLabel}</span>
                      )}
                    </span>
                    {entry.statusLabel && (
                      <span className={TONE_CLASS[entry.statusTone ?? 'positive']}>
                        {entry.statusLabel}
                      </span>
                    )}
                  </div>

                  {entry.reference && (
                    <p
                      className="block max-w-full truncate font-mono-plex text-[13px] text-[#64748b]"
                      title={entry.reference}
                    >
                      {entry.reference}
                    </p>
                  )}
                </div>
              );

              return (
                <li key={entry.key} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -start-[31px] top-5 h-2.5 w-2.5 rounded-full bg-[#2c5ead] ring-4 ring-white"
                  />
                  {entry.onClick ? (
                    <button
                      type="button"
                      onClick={entry.onClick}
                      aria-label={entry.ariaLabel ?? `${entry.title} — ${entry.amount}`}
                      className="group block w-full cursor-pointer rounded-xl border border-[#e2e8f0] bg-white px-5 py-4 text-left transition-all duration-200 ease-in-out hover:border-[#bfd2ec] hover:bg-[#f8fbff] hover:shadow-[0_2px_8px_rgba(44,94,173,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c5ead]"
                    >
                      {cardContent}
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[#e2e8f0] bg-white px-5 py-4">
                      {cardContent}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
};

import React from 'react';
import type { Language } from '../../types/tax';
import type { PaymentStatusHistoryEntry } from '../../services/paymentStatusLifecycle';
import { PaymentStatusBadge } from './PaymentStatusBadge';

export interface StatusHistoryTimelineProps {
  entries: readonly PaymentStatusHistoryEntry[];
  language: Language;
  title?: string;
  testId?: string;
}

export function formatLifecycleDateTime(
  iso: string | null | undefined,
  language: Language,
): string {
  if (!iso) return language === 'bn' ? 'পাওয়া যায়নি' : 'Not available';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return date.toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Dhaka',
  });
}

/**
 * Reusable chronological status & audit history timeline rendered inside
 * transaction details and correction/report detail views.
 */
export const StatusHistoryTimeline: React.FC<StatusHistoryTimelineProps> = ({
  entries,
  language,
  title,
  testId = 'status-history-timeline',
}) => {
  if (!entries.length) return null;
  const bn = language === 'bn';
  const heading = title ?? (bn ? 'অবস্থার ইতিহাস' : 'Status history');

  return (
    <section
      className="space-y-2.5"
      aria-label={heading}
      data-testid={testId}
    >
      <h3 className="text-[14px] font-semibold text-[#172033]">
        {heading}
      </h3>
      <ol className="divide-y divide-[#eef2f6] rounded-xl border border-[#e2e8f0] bg-[#f8fafc]/60">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
            data-testid="status-history-entry"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <PaymentStatusBadge
                  status={entry.status}
                  language={language}
                  testId="status-history-badge"
                />
                <span className="text-[13px] font-medium text-[#334155]">
                  {entry.actorLabel}
                </span>
              </div>
              {entry.note ? (
                <p className="text-[13px] leading-relaxed text-[#475569] break-words">
                  {entry.note}
                </p>
              ) : null}
            </div>
            <time
              className="shrink-0 text-[12px] font-medium text-[#64748b] tabular-nums"
              dateTime={entry.timestamp ?? undefined}
            >
              {formatLifecycleDateTime(entry.timestamp, language)}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
};

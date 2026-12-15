import React from 'react';
import type { Language } from '../../types/tax';
import { formatUiDateTime } from '../../utils/timeFormat';
import type { PaymentStatusHistoryEntry } from '../../services/paymentStatusLifecycle';
import { PaymentStatusBadge } from './PaymentStatusBadge';

export interface StatusHistoryTimelineProps {
  entries: readonly PaymentStatusHistoryEntry[];
  language: Language;
  testId?: string;
}

export function StatusHistoryTimeline({
  entries,
  language,
  testId,
}: StatusHistoryTimelineProps) {
  if (!entries.length) return null;
  const bn = language === 'bn';

  return (
    <section
      data-testid={testId}
      aria-label={bn ? 'অবস্থার ইতিহাস' : 'Status history'}
      className="space-y-2.5 rounded-xl border border-taxpay-border bg-[#f8fafc]/70 p-3.5"
    >
      <p className="text-[14px] font-semibold text-taxpay-text">
        {bn ? 'অবস্থার ধারাবাহিকতা' : 'Status timeline'}
      </p>
      <ol className="space-y-2.5">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-taxpay-border bg-white px-3 py-2.5 text-sm"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-semibold text-taxpay-text">{entry.title}</p>
              {entry.occurredAt && (
                <p className="text-sm text-taxpay-muted">
                  {formatUiDateTime(entry.occurredAt, language, { timeZone: 'Asia/Dhaka' })}
                </p>
              )}
              {entry.note && (
                <p className="text-sm text-taxpay-muted break-words">{entry.note}</p>
              )}
            </div>
            <PaymentStatusBadge status={entry.status} language={language} />
          </li>
        ))}
      </ol>
    </section>
  );
}

import React from 'react';
import type { Language } from '../../types/tax';
import { formatUiDateTime } from '../../utils/timeFormat';
import type {
  CanonicalPaymentStatus,
  CorrectionFieldDiff,
  PaymentStatusHistoryEntry,
} from '../../services/paymentStatusLifecycle';
import { TaxPayModal } from './TaxPayModal';
import { PaymentStatusBadge } from './PaymentStatusBadge';
import { StatusHistoryTimeline } from './StatusHistoryTimeline';

export interface CorrectionRequestDetailsModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  isReport?: boolean;
  submittedAt?: string | null;
  status: CanonicalPaymentStatus;
  paymentHeadLabel?: string | null;
  amountLabel?: string | null;
  paymentReference?: string;
  caseReference?: string;
  diffs?: readonly CorrectionFieldDiff[];
  reason?: string | null;
  decisionAt?: string | null;
  reviewRemarks?: string | null;
  isDecided?: boolean;
  historyEntries?: readonly PaymentStatusHistoryEntry[];
  extraContent?: React.ReactNode;
}

export function CorrectionRequestDetailsModal({
  open,
  onClose,
  language,
  isReport = false,
  submittedAt,
  status,
  paymentHeadLabel,
  amountLabel,
  paymentReference,
  caseReference,
  diffs = [],
  reason,
  decisionAt,
  reviewRemarks,
  isDecided = false,
  historyEntries = [],
  extraContent,
}: CorrectionRequestDetailsModalProps) {
  if (!open) return null;
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);

  return (
    <TaxPayModal
      title={
        isReport
          ? tr('Payment report details', 'পেমেন্ট রিপোর্টের বিবরণ')
          : tr('Correction request details', 'সংশোধনের আবেদনের বিবরণ')
      }
      onClose={onClose}
      closeIconLabel={tr('Close modal', 'বন্ধ করুন')}
      hideFooter
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-taxpay-border bg-[#f8fafc]/80 px-4 py-3">
          <div className="space-y-0.5 text-sm">
            {caseReference && (
              <p className="font-semibold text-taxpay-text">
                {tr('Case reference', 'কেস রেফারেন্স')}: <span className="font-mono">{caseReference}</span>
              </p>
            )}
            {submittedAt && (
              <p className="text-taxpay-muted">
                {tr('Submitted', 'জমা দেওয়া হয়েছে')}: {formatUiDateTime(submittedAt, language, { timeZone: 'Asia/Dhaka' })}
              </p>
            )}
          </div>
          <PaymentStatusBadge status={status} language={language} />
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-taxpay-border bg-white p-4 text-sm sm:grid-cols-2">
          {paymentReference && (
            <div>
              <dt className="text-taxpay-muted">{tr('Payment reference', 'পেমেন্ট রেফারেন্স')}</dt>
              <dd className="mt-0.5 font-mono font-medium text-taxpay-text break-all">{paymentReference}</dd>
            </div>
          )}
          {paymentHeadLabel && (
            <div>
              <dt className="text-taxpay-muted">{tr('Payment head', 'পেমেন্ট খাত')}</dt>
              <dd className="mt-0.5 font-medium text-taxpay-text">{paymentHeadLabel}</dd>
            </div>
          )}
          {amountLabel && (
            <div>
              <dt className="text-taxpay-muted">{tr('Amount', 'পরিমাণ')}</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-taxpay-text">{amountLabel}</dd>
            </div>
          )}
        </dl>

        {diffs.length > 0 && (
          <section className="space-y-2 rounded-xl border border-taxpay-border bg-white p-4">
            <h3 className="text-[14px] font-semibold text-taxpay-text">
              {tr('Requested changes', 'প্রস্তাবিত পরিবর্তন')}
            </h3>
            <ul className="space-y-2 text-sm">
              {diffs.map((diff) => (
                <li key={diff.key} className="rounded-lg border border-taxpay-border bg-[#f8fafc] px-3 py-2">
                  <p className="font-medium text-taxpay-text">{diff.fieldLabel}</p>
                  <p className="mt-0.5 text-taxpay-muted">
                    <span>{diff.originalValue}</span>
                    <span className="mx-1.5" aria-hidden="true">→</span>
                    <strong className="font-semibold text-taxpay-text">{diff.requestedValue}</strong>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {reason && (
          <section className="space-y-1 rounded-xl border border-taxpay-border bg-white p-4 text-sm">
            <p className="font-semibold text-taxpay-text">{tr('Reason', 'কারণ')}</p>
            <p className="whitespace-pre-wrap text-taxpay-muted break-words">{reason}</p>
          </section>
        )}

        {(isDecided || reviewRemarks || decisionAt) && (
          <section className="space-y-1.5 rounded-xl border border-taxpay-border bg-[#f8fafc]/70 p-4 text-sm">
            <p className="font-semibold text-taxpay-text">{tr('Review decision', 'পর্যালোচনার সিদ্ধান্ত')}</p>
            {decisionAt && (
              <p className="text-taxpay-muted">
                {tr('Updated', 'হালনাগাদ')}: {formatUiDateTime(decisionAt, language, { timeZone: 'Asia/Dhaka' })}
              </p>
            )}
            {reviewRemarks && <p className="text-taxpay-text break-words">{reviewRemarks}</p>}
          </section>
        )}

        {historyEntries.length > 0 && (
          <StatusHistoryTimeline entries={historyEntries} language={language} />
        )}

        {extraContent}
      </div>
    </TaxPayModal>
  );
}

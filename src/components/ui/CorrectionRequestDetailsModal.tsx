import React from 'react';
import type { Language } from '../../types/tax';
import type {
  CanonicalPaymentStatus,
  CorrectionFieldDiff,
  PaymentStatusHistoryEntry,
} from '../../services/paymentStatusLifecycle';
import { TaxPayModal } from './TaxPayModal';
import { PaymentStatusBadge } from './PaymentStatusBadge';
import {
  formatLifecycleDateTime,
  StatusHistoryTimeline,
} from './StatusHistoryTimeline';

export interface CorrectionRequestDetailsModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  isReport: boolean;
  submittedAt: string | null | undefined;
  status: CanonicalPaymentStatus;
  paymentHeadLabel?: string | null;
  amountLabel?: string | null;
  paymentReference?: string | null;
  caseReference?: string | null;
  diffs: readonly CorrectionFieldDiff[];
  reason: string;
  decisionAt?: string | null;
  reviewRemarks?: string | null;
  isDecided: boolean;
  historyEntries?: readonly PaymentStatusHistoryEntry[];
  extraContent?: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
}

/**
 * Unified, responsive detail modal for Issues & Corrections (both correction
 * requests and recipient payment reports).
 * Matches the approved layout: Submitted on + Status strip, clean Requested
 * changes diff table, Reason box, Office decision card, and preserved
 * reference + status history details.
 */
export const CorrectionRequestDetailsModal: React.FC<
  CorrectionRequestDetailsModalProps
> = ({
  open,
  onClose,
  language,
  isReport,
  submittedAt,
  status,
  paymentHeadLabel,
  amountLabel,
  paymentReference,
  caseReference,
  diffs,
  reason,
  decisionAt,
  reviewRemarks,
  isDecided,
  historyEntries = [],
  extraContent,
  footer,
  testId = 'correction-request-details-modal',
}) => {
  const bn = language === 'bn';
  const title = isReport
    ? bn
      ? 'পেমেন্ট রিপোর্টের বিবরণ'
      : 'Payment report details'
    : bn
      ? 'সংশোধন আবেদনের বিবরণ'
      : 'Correction request details';

  const reasonTitle = isReport
    ? bn
      ? 'রিপোর্টের কারণ'
      : 'Reason for reporting'
    : bn
      ? 'সংশোধনের কারণ'
      : 'Reason for correction';

  if (!open) return null;

  return (
    <TaxPayModal
      onClose={onClose}
      title={title}
      closeIconLabel={bn ? 'বন্ধ করুন' : 'Close modal'}
      hideFooter={!footer}
      footer={footer}
      className="correction-request-details-modal"
    >
      <div className="space-y-5 text-[#172033]" data-testid={testId}>
        {/* Top summary card: Submitted on + unified Status badge */}
        <div
          className="flex flex-col gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc]/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          data-testid="correction-details-summary"
        >
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#64748b]">
              {bn ? 'জমা দেওয়ার সময়' : 'Submitted on'}
            </p>
            <p className="mt-0.5 text-[15px] font-medium text-[#172033] tabular-nums">
              {formatLifecycleDateTime(submittedAt, language)}
            </p>
          </div>
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <p className="text-[12px] font-medium text-[#64748b]">
              {bn ? 'অবস্থা' : 'Status'}
            </p>
            <PaymentStatusBadge
              status={status}
              language={language}
              testId="correction-details-status-badge"
            />
          </div>
        </div>

        {/* Requested changes (only for corrections with actual changed fields) */}
        {!isReport && diffs.length > 0 ? (
          <section
            className="space-y-2.5"
            aria-label={bn ? 'অনুরোধকৃত পরিবর্তন' : 'Requested changes'}
            data-testid="correction-requested-changes"
          >
            <h3 className="text-[14px] font-semibold text-[#172033]">
              {bn ? 'অনুরোধকৃত পরিবর্তন' : 'Requested changes'}
            </h3>
            <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white">
              {/* Desktop / tablet clean 3-column table */}
              <div className="hidden sm:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                      <th className="px-4 py-2.5 text-[13px] font-medium text-[#64748b]">
                        {bn ? 'তথ্য' : 'Field'}
                      </th>
                      <th className="px-4 py-2.5 text-[13px] font-medium text-[#64748b]">
                        {bn ? 'আগের মান' : 'Original value'}
                      </th>
                      <th className="px-4 py-2.5 text-[13px] font-medium text-[#64748b]">
                        {bn ? 'অনুরোধকৃত মান' : 'Requested value'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2f6]">
                    {diffs.map((diff) => (
                      <tr key={diff.key}>
                        <td className="px-4 py-3 text-[14px] font-semibold text-[#172033]">
                          {diff.fieldLabel}
                        </td>
                        <td className="px-4 py-3 text-[14px] text-[#64748b]">
                          {diff.originalValue}
                        </td>
                        <td className="px-4 py-3 text-[14px] font-semibold text-[#172033]">
                          {diff.requestedValue}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile responsive card stack */}
              <div className="divide-y divide-[#eef2f6] sm:hidden">
                {diffs.map((diff) => (
                  <div key={diff.key} className="space-y-2 px-4 py-3">
                    <p className="text-[14px] font-semibold text-[#172033]">
                      {diff.fieldLabel}
                    </p>
                    <div className="grid grid-cols-2 gap-3 text-[13px]">
                      <div>
                        <p className="text-[#64748b]">
                          {bn ? 'আগের মান' : 'Original value'}
                        </p>
                        <p className="mt-0.5 text-[#475569]">
                          {diff.originalValue}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#64748b]">
                          {bn ? 'অনুরোধকৃত মান' : 'Requested value'}
                        </p>
                        <p className="mt-0.5 font-semibold text-[#172033]">
                          {diff.requestedValue}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Reason box */}
        <section className="space-y-2" aria-label={reasonTitle}>
          <h3 className="text-[14px] font-semibold text-[#172033]">
            {reasonTitle}
          </h3>
          <div className="rounded-xl border border-[#e2e8f0] bg-white px-4 py-3 text-[14px] leading-relaxed text-[#334155] break-words">
            {reason.trim() || (bn ? 'কোনো কারণ উল্লেখ করা হয়নি।' : 'No reason recorded.')}
          </div>
        </section>

        {/* Office decision */}
        <section
          className="space-y-2"
          aria-label={bn ? 'অফিসের সিদ্ধান্ত' : 'Office decision'}
          data-testid="correction-office-decision"
        >
          <h3 className="text-[14px] font-semibold text-[#172033]">
            {bn ? 'অফিসের সিদ্ধান্ত' : 'Office decision'}
          </h3>
          <div className="rounded-xl border border-[#e2e8f0] bg-white px-4 py-3.5">
            {isDecided ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-[12px] font-medium text-[#64748b]">
                    {bn ? 'সিদ্ধান্তের তারিখ ও সময়' : 'Decision date & time'}
                  </p>
                  <p className="mt-1 text-[14px] font-medium text-[#172033] tabular-nums">
                    {formatLifecycleDateTime(decisionAt, language)}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] font-medium text-[#64748b]">
                    {bn ? 'পর্যালোচনার মন্তব্য' : 'Review remarks'}
                  </p>
                  <p className="mt-1 text-[14px] leading-relaxed text-[#334155] break-words">
                    {reviewRemarks?.trim() ||
                      (bn
                        ? 'অফিস পর্যালোচনা সম্পন্ন হয়েছে।'
                        : 'Office review decision recorded.')}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[14px] text-[#475569]">
                {bn
                  ? 'এই আবেদনটি বর্তমানে অফিস পর্যালোচনার অপেক্ষায় রয়েছে।'
                  : 'This request is currently awaiting Office review.'}
              </p>
            )}
          </div>
        </section>

        {/* Optional approved projection or extra panels */}
        {extraContent}

        {/* Preserved payment & reference details (removed from table rows, preserved here) */}
        {(paymentHeadLabel || amountLabel || paymentReference || caseReference) ? (
          <section
            className="space-y-2"
            aria-label={bn ? 'পেমেন্ট ও রেফারেন্স তথ্য' : 'Payment & reference details'}
            data-testid="correction-reference-details"
          >
            <h3 className="text-[14px] font-semibold text-[#172033]">
              {bn ? 'পেমেন্ট ও রেফারেন্স তথ্য' : 'Payment & reference details'}
            </h3>
            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc]/60 px-4 py-3.5 text-[13px] sm:grid-cols-2">
              {paymentHeadLabel ? (
                <div>
                  <dt className="text-[#64748b]">
                    {bn ? 'পেমেন্ট খাত' : 'Payment head'}
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#172033]">
                    {paymentHeadLabel}
                  </dd>
                </div>
              ) : null}
              {amountLabel ? (
                <div>
                  <dt className="text-[#64748b]">
                    {bn ? 'পরিমাণ' : 'Amount'}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[#172033] tabular-nums">
                    {amountLabel}
                  </dd>
                </div>
              ) : null}
              {paymentReference ? (
                <div className="sm:col-span-2">
                  <dt className="text-[#64748b]">
                    {bn ? 'পেমেন্ট রেফারেন্স' : 'Payment reference'}
                  </dt>
                  <dd className="mt-0.5 font-mono text-[12px] text-[#334155] break-all">
                    {paymentReference}
                  </dd>
                </div>
              ) : null}
              {caseReference ? (
                <div className="sm:col-span-2">
                  <dt className="text-[#64748b]">
                    {bn ? 'আবেদন রেফারেন্স' : 'Request reference'}
                  </dt>
                  <dd className="mt-0.5 font-mono text-[12px] text-[#334155] break-all">
                    {caseReference}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        ) : null}

        {/* Preserved historical status timeline */}
        <StatusHistoryTimeline
          entries={historyEntries}
          language={language}
          testId="correction-status-history"
        />
      </div>
    </TaxPayModal>
  );
};

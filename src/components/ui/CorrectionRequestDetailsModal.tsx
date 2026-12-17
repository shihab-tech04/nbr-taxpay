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
import { TaxPayTablePanel, TaxPayTableViewport, TaxPayUnifiedTable } from './TaxPayDataTable';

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
  caseReference,
  paymentReference,
  status,
  diffs = [],
  reason,
  decisionAt,
  reviewRemarks,
  isDecided = false,
  extraContent,
}: CorrectionRequestDetailsModalProps) {
  if (!open) return null;
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);

  const formattedSubmittedAt = submittedAt
    ? formatUiDateTime(submittedAt, language, { timeZone: 'Asia/Dhaka' })
    : '—';
  const formattedDecisionAt = decisionAt
    ? formatUiDateTime(decisionAt, language, { timeZone: 'Asia/Dhaka' })
    : '—';
  const showOfficeDecision = Boolean(isDecided || decisionAt || reviewRemarks);

  return (
    <TaxPayModal
      title={
        isReport
          ? tr('Payment report details', 'পেমেন্ট রিপোর্টের বিবরণ')
          : tr('Correction request details', 'সংশোধনের আবেদনের বিবরণ')
      }
      onClose={onClose}
      closeIconLabel={tr('Close modal', 'বন্ধ করুন')}
      className="taxpay-correction-details-modal"
      hideFooter
    >
      <div className="space-y-5" data-testid="correction-request-details-modal">
        {/* Top summary band: Submitted on + Status */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-taxpay-border bg-taxpay-surface-subtle px-5 py-4">
          <div className="space-y-1">
            <span className="block text-sm font-normal text-taxpay-muted">
              {tr('Submitted on', 'জমা দেওয়ার তারিখ')}
            </span>
            <p className="text-[15px] font-semibold text-taxpay-text">{formattedSubmittedAt}</p>
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <span className="text-sm font-normal text-taxpay-muted">
              {tr('Status', 'অবস্থা')}
            </span>
            <PaymentStatusBadge status={status} language={language} />
          </div>
        </div>

        {(caseReference || paymentReference) && (
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {caseReference && (
              <div className="min-w-0">
                <dt className="text-[#64748b]">{tr('Case reference', 'কেস রেফারেন্স')}</dt>
                <dd className="break-all text-[#0f172a]" dir="ltr">{caseReference}</dd>
              </div>
            )}
            {paymentReference && (
              <div className="min-w-0">
                <dt className="text-[#64748b]">{tr('Original payment reference', 'মূল পেমেন্টের রেফারেন্স')}</dt>
                <dd className="break-all text-[#0f172a]" dir="ltr">{paymentReference}</dd>
              </div>
            )}
          </dl>
        )}

        {/* Requested changes 3-column table */}
        {diffs.length > 0 && (
          <section className="space-y-2.5" aria-label={tr('Requested changes', 'প্রস্তাবিত পরিবর্তন')}>
            <h3 className="text-[16px] font-semibold text-taxpay-text">
              {tr('Requested changes', 'প্রস্তাবিত পরিবর্তন')}
            </h3>
            <TaxPayTablePanel className="overflow-hidden rounded-2xl border border-taxpay-border bg-white">
              <TaxPayTableViewport>
                <TaxPayUnifiedTable className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th scope="col" className="px-4 py-3 font-normal">
                        {tr('Field', 'ক্ষেত্র')}
                      </th>
                      <th scope="col" className="px-4 py-3 font-normal">
                        {tr('Original value', 'মূল তথ্য')}
                      </th>
                      <th scope="col" className="px-4 py-3 font-normal text-taxpay-text">
                        {tr('Requested value', 'প্রস্তাবিত তথ্য')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffs.map((diff) => (
                      <tr key={diff.key}>
                        <td className="px-4 py-3.5 font-semibold text-taxpay-text">{diff.fieldLabel}</td>
                        <td className="px-4 py-3.5 text-taxpay-muted">{diff.originalValue}</td>
                        <td className="px-4 py-3.5 font-semibold text-taxpay-text">{diff.requestedValue}</td>
                      </tr>
                    ))}
                  </tbody>
                </TaxPayUnifiedTable>
              </TaxPayTableViewport>
            </TaxPayTablePanel>
          </section>
        )}

        {/* Reason for correction */}
        {reason && (
          <section
            className="space-y-2.5 border-t border-[#e8ecf2] pt-5"
            aria-label={
              isReport
                ? tr('Reason for report', 'রিপোর্টের কারণ')
                : tr('Reason for correction', 'সংশোধনের কারণ')
            }
          >
            <h3 className="text-[16px] font-semibold text-[#0f172a]">
              {isReport
                ? tr('Reason for report', 'রিপোর্টের কারণ')
                : tr('Reason for correction', 'সংশোধনের কারণ')}
            </h3>
            <div className="rounded-2xl border border-taxpay-border bg-white px-4 py-3.5 text-[15px] leading-relaxed text-taxpay-text">
              <p className="whitespace-pre-wrap break-words">{reason}</p>
            </div>
          </section>
        )}

        {/* Office decision */}
        {showOfficeDecision && (
          <section
            className="space-y-2.5 border-t border-taxpay-border pt-5"
            aria-label={tr('Office decision', 'অফিসের সিদ্ধান্ত')}
          >
            <h3 className="text-[16px] font-semibold text-taxpay-text">
              {tr('Office decision', 'অফিসের সিদ্ধান্ত')}
            </h3>
            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-taxpay-border bg-white px-5 py-4 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)]">
              <div className="space-y-1">
                <span className="block text-sm font-normal text-taxpay-muted">
                  {tr('Decision date & time', 'সিদ্ধান্তের তারিখ ও সময়')}
                </span>
                <p className="text-[15px] font-semibold text-taxpay-text">{formattedDecisionAt}</p>
              </div>
              <div className="space-y-1">
                <span className="block text-sm font-normal text-taxpay-muted">
                  {tr('Review remarks', 'পর্যালোচনার মন্তব্য')}
                </span>
                <p className="text-[15px] leading-relaxed text-taxpay-text break-words">
                  {reviewRemarks || tr('No remarks recorded.', 'কোনো মন্তব্য লিপিবদ্ধ নেই।')}
                </p>
              </div>
            </div>
          </section>
        )}

        {extraContent}
      </div>
    </TaxPayModal>
  );
}

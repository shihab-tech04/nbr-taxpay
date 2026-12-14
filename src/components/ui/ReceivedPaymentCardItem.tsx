import React from 'react';
import type { Language } from '../../types/tax';

export interface ReceivedPaymentCardItemProps {
  paymentId?: string;
  title: string;
  amountLabel: string;
  facilitatedByLabel: string;
  assessmentYearLabel: string;
  dateTimeLabel: string;
  language: Language;
  canReport: boolean;
  busy?: boolean;
  onReport?: () => void;
  onViewCertificate: () => void;
  reportButtonRef?: (node: HTMLButtonElement | null) => void;
  viewButtonRef?: (node: HTMLButtonElement | null) => void;
}

/**
 * Reusable structured card for the Received payments popup matching the
 * approved layout: bold head left, bold dark amount right, 2-column
 * Facilitated by / Assessment year metadata + Payment date & time, divider,
 * and right-aligned outline Report payment (when eligible) + primary View certificate.
 */
export const ReceivedPaymentCardItem: React.FC<ReceivedPaymentCardItemProps> = ({
  paymentId,
  title,
  amountLabel,
  facilitatedByLabel,
  assessmentYearLabel,
  dateTimeLabel,
  language,
  canReport,
  busy = false,
  onReport,
  onViewCertificate,
  reportButtonRef,
  viewButtonRef,
}) => {
  const bn = language === 'bn';

  return (
    <article
      className="rounded-xl border border-[#e2e8f0] bg-white p-4 sm:p-5 space-y-4"
      data-testid="received-payment-card"
      data-payment-id={paymentId}
    >
      {/* Top row: Payment title + bold dark amount */}
      <div className="flex items-start justify-between gap-4">
        <h3 className="min-w-0 text-[16px] font-semibold leading-snug text-[#172033]">
          {title}
        </h3>
        <span
          className="shrink-0 text-[16px] font-semibold leading-snug text-[#172033] tabular-nums"
          data-testid="received-payment-card-amount"
        >
          {amountLabel}
        </span>
      </div>

      {/* Structured metadata grid */}
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-[12px] font-medium text-[#64748b]">
            {bn ? 'যিনি পরিশোধ করেছেন' : 'Facilitated by'}
          </dt>
          <dd className="mt-0.5 text-[14px] font-medium text-[#172033] break-words">
            {facilitatedByLabel}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[12px] font-medium text-[#64748b]">
            {bn ? 'করবর্ষ' : 'Assessment year'}
          </dt>
          <dd className="mt-0.5 text-[14px] font-medium text-[#172033] tabular-nums">
            {assessmentYearLabel}
          </dd>
        </div>
        <div className="min-w-0 sm:col-span-2">
          <dt className="text-[12px] font-medium text-[#64748b]">
            {bn ? 'পেমেন্টের তারিখ ও সময়' : 'Payment date & time'}
          </dt>
          <dd className="mt-0.5 text-[14px] font-medium text-[#172033] tabular-nums">
            {dateTimeLabel}
          </dd>
        </div>
      </dl>

      {/* Hairline divider + right-aligned actions */}
      <div className="received-payment-card__actions flex flex-wrap items-center justify-end gap-2.5 border-t border-[#e5eaf0] pt-3.5">
        {canReport && onReport ? (
          <button
            type="button"
            ref={reportButtonRef}
            disabled={busy}
            className="receipt-view__action receipt-view__action--secondary"
            data-testid="received-payment-card-report"
            onClick={onReport}
          >
            {bn ? 'পেমেন্ট রিপোর্ট করুন' : 'Report payment'}
          </button>
        ) : null}
        <button
          type="button"
          ref={viewButtonRef}
          disabled={busy}
          className="receipt-view__action receipt-view__action--primary"
          data-testid="received-payment-card-view-certificate"
          onClick={onViewCertificate}
        >
          {bn ? 'সার্টিফিকেট দেখুন' : 'View certificate'}
        </button>
      </div>
    </article>
  );
};

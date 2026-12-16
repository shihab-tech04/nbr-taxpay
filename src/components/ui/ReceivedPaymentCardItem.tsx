import React from 'react';
import { FileCheck2, Flag } from 'lucide-react';
import type { Language } from '../../types/tax';
import { UiButton } from './Controls';

export interface ReceivedPaymentCardItemProps {
  paymentId: string;
  title: string;
  amountLabel: string;
  facilitatedByLabel: string;
  assessmentYearLabel: string;
  dateTimeLabel: string;
  dateTime: string;
  language: Language;
  canReport?: boolean;
  busy?: boolean;
  onReport?: () => void;
  onViewCertificate: () => void;
  reportButtonRef?: (element: HTMLButtonElement | null) => void;
  viewButtonRef?: (element: HTMLButtonElement | null) => void;
}

export function ReceivedPaymentCardItem({
  paymentId,
  title,
  amountLabel,
  facilitatedByLabel,
  assessmentYearLabel,
  dateTimeLabel,
  dateTime,
  language,
  canReport = false,
  busy = false,
  onReport,
  onViewCertificate,
  reportButtonRef,
  viewButtonRef,
}: ReceivedPaymentCardItemProps) {
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);

  return (
    <article
      data-testid="received-payment-card"
      data-payment-id={paymentId}
      data-received-payment-id={paymentId}
      className="space-y-3 rounded-2xl border border-taxpay-border bg-white p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-taxpay-text">{title}</h3>
        <p className="text-[15px] font-semibold tabular-nums text-taxpay-text">{amountLabel}</p>
      </div>
      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-taxpay-muted">{tr('Paid by', 'পরিশোধকারী')}</dt>
          <dd className="font-normal text-taxpay-text">{facilitatedByLabel}</dd>
        </div>
        <div>
          <dt className="text-taxpay-muted">{tr('Assessment year', 'করবর্ষ')}</dt>
          <dd className="font-normal text-taxpay-text">{assessmentYearLabel}</dd>
        </div>
        <div>
          <dt className="text-taxpay-muted">{tr('Date & time', 'তারিখ ও সময়')}</dt>
          <dd className="font-normal text-taxpay-text"><time dateTime={dateTime}>{dateTimeLabel}</time></dd>
        </div>
      </dl>
      <div className="received-payment-card__actions flex flex-nowrap items-stretch justify-end gap-2 pt-1">
        {canReport && onReport && (
          <UiButton
            ref={reportButtonRef}
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onReport}
            aria-label={tr('Report payment', 'পেমেন্ট রিপোর্ট করুন')}
            className="receipt-view__action receipt-view__action--secondary"
          >
            <Flag size={16} aria-hidden="true" />
            <span>{tr('Report', 'রিপোর্ট করুন')}</span>
          </UiButton>
        )}
        <UiButton
          ref={viewButtonRef}
          type="button"
          variant="primary"
          disabled={busy}
          onClick={onViewCertificate}
          className="receipt-view__action receipt-view__action--primary"
        >
          <FileCheck2 size={16} aria-hidden="true" />
          <span>{tr('View certificate', 'সনদ দেখুন')}</span>
        </UiButton>
      </div>
    </article>
  );
}

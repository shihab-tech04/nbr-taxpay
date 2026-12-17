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
      className="received-payment-card rounded-[8px] border border-taxpay-border bg-white p-4"
    >
      <div className="received-payment-card__head flex flex-wrap items-start justify-between gap-3">
        <h3 className="received-payment-card__title text-[16px] font-semibold leading-snug text-taxpay-text">{title}</h3>
        <p className="received-payment-card__amount text-[20px] font-bold leading-tight tabular-nums text-taxpay-text">{amountLabel}</p>
      </div>
      <dl className="received-payment-card__meta">
        <div className="received-payment-card__field">
          <dt className="received-payment-card__label">{tr('Facilitated by', 'সহায়তাকারী')}</dt>
          <dd className="received-payment-card__value">{facilitatedByLabel}</dd>
        </div>
        <div className="received-payment-card__field">
          <dt className="received-payment-card__label">{tr('Assessment year', 'করবর্ষ')}</dt>
          <dd className="received-payment-card__value">{assessmentYearLabel}</dd>
        </div>
        <div className="received-payment-card__field received-payment-card__field--full">
          <dt className="received-payment-card__label">{tr('Payment date & time', 'পেমেন্টের তারিখ ও সময়')}</dt>
          <dd className="received-payment-card__value"><time dateTime={dateTime}>{dateTimeLabel}</time></dd>
        </div>
      </dl>
      <div className="received-payment-card__actions flex flex-nowrap items-stretch justify-end gap-2">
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
            <span>{tr('Report payment', 'পেমেন্ট রিপোর্ট করুন')}</span>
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

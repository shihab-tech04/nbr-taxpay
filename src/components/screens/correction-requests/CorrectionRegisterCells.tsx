import React from 'react';
import { TransactionPartyCell, TransactionSummaryCell } from '../../ui/TaxPayTransactionGrid';
import { formatCurrency } from '../../../services/numberFormat';
import {
  formatReadableAssessmentYear,
  formatReadablePaymentHead,
} from '../../../services/paymentStatusLifecycle';
import { formatUiDateTime } from '../../../utils/timeFormat';
import type { ChallanReceipt, CorrectionRequest, Language } from '../../../types/tax';
import type { VisibleCorrection } from './helpers';

export function resolveCorrectionHeadLabel(
  correction: VisibleCorrection,
  language: Language,
  receipt?: ChallanReceipt | null,
): string {
  const allocation =
    receipt?.allocationItems?.find((a) => correction.targetAllocationId && a.allocationId === correction.targetAllocationId) ??
    (typeof correction.targetAllocationIndex === 'number' ? receipt?.allocationItems?.[correction.targetAllocationIndex] : undefined) ??
    (receipt?.allocationItems?.length === 1 ? receipt.allocationItems[0] : undefined);
  const fallbackHead =
    (allocation ? (language === 'bn' ? allocation.paymentServiceBn : allocation.paymentServiceEn) : undefined) ??
    receipt?.items?.[0]?.headNameEn ??
    (correction.caseKind === 'UNSOLICITED_PAYMENT_REPORT'
      ? language === 'bn'
        ? 'পেমেন্ট রিপোর্ট'
        : 'Payment report'
      : language === 'bn'
        ? 'সংশোধনের আবেদন'
        : 'Correction request');
  return formatReadablePaymentHead(correction.currentHeadCode, language, fallbackHead);
}

export function resolveCorrectionAmountLabel(
  correction: CorrectionRequest,
  receipt: ChallanReceipt | null | undefined,
  language: Language,
): string | null {
  const allocation =
    receipt?.allocationItems?.find((a) => correction.targetAllocationId && a.allocationId === correction.targetAllocationId) ??
    (typeof correction.targetAllocationIndex === 'number' ? receipt?.allocationItems?.[correction.targetAllocationIndex] : undefined);
  const amount = allocation
    ? allocation.amountMinor / 100
    : receipt && !receipt.allocationItems?.length
      ? receipt.totalAmount
      : receipt?.allocationItems?.length === 1
        ? receipt.allocationItems[0].amountMinor / 100
        : receipt && receipt.totalAmount > 0
          ? receipt.totalAmount
          : undefined;
  return amount === undefined ? null : formatCurrency(amount, language);
}

export const CorrectionHeadCell: React.FC<{
  correction: VisibleCorrection;
  receipt?: ChallanReceipt | null;
  language: Language;
}> = ({ correction, receipt, language }) => (
  <TransactionSummaryCell
    language={language}
    values={[resolveCorrectionHeadLabel(correction, language, receipt)]}
  />
);

export const CorrectionDateCell: React.FC<{ correction: VisibleCorrection; language: Language }> = ({ correction, language }) => (
  <div className="space-y-0.5">
    {correction.currentAssessmentYear ? (
      <p className="font-semibold text-taxpay-text">{formatReadableAssessmentYear(correction.currentAssessmentYear)}</p>
    ) : null}
    <time dateTime={correction.requestDate} className="block text-sm text-taxpay-muted">
      {formatUiDateTime(correction.requestDate, language, { timeZone: 'Asia/Dhaka', fallback: language === 'bn' ? 'তথ্য নেই' : 'Not recorded' })}
    </time>
  </div>
);

export const CorrectionPartyByCell: React.FC<{ receipt?: ChallanReceipt | null; language: Language }> = ({ receipt, language }) => (
  <TransactionPartyCell language={language} parties={receipt?.payerName ? [{ name: receipt.payerName, tin: receipt.payerTin }] : []} />
);

export const CorrectionPartyForCell: React.FC<{ correction: CorrectionRequest; receipt?: ChallanReceipt | null; language: Language }> = ({
  correction,
  receipt,
  language,
}) => {
  const allocation =
    receipt?.allocationItems?.find((a) => correction.targetAllocationId && a.allocationId === correction.targetAllocationId) ??
    (typeof correction.targetAllocationIndex === 'number' ? receipt?.allocationItems?.[correction.targetAllocationIndex] : undefined) ??
    (receipt?.allocationItems?.length === 1 ? receipt.allocationItems[0] : undefined);
  return (
    <TransactionPartyCell
      language={language}
      parties={
        allocation
          ? [{ name: allocation.taxpayerName, tin: allocation.taxpayerTin }]
          : receipt?.taxpayerName && !receipt.allocationItems?.length
            ? [{ name: receipt.taxpayerName, tin: receipt.taxpayerTin }]
            : []
      }
    />
  );
};

export const CorrectionAmountCell: React.FC<{ correction: CorrectionRequest; receipt?: ChallanReceipt | null; language: Language }> = ({
  correction,
  receipt,
  language,
}) => {
  const formatted = resolveCorrectionAmountLabel(correction, receipt, language);
  return <p className="font-semibold tabular-nums whitespace-nowrap">{formatted ?? '—'}</p>;
};

export const ApprovedCorrectionProjectionCard: React.FC<{
  language: Language;
  appliedCorrection: NonNullable<VisibleCorrection['appliedCorrection']>;
}> = ({ language, appliedCorrection }) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  return (
    <section data-testid="approved-correction-projection" className="rounded-xl border border-taxpay-success/30 bg-taxpay-success/10 p-4">
      <h3 className="text-[14px] font-semibold text-[#172033]">{tr('Approved correction details', 'অনুমোদিত সংশোধনের বিবরণ')}</h3>
      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        {[
          [tr('Assessment year', 'করবর্ষ'), appliedCorrection.assessmentYear ? formatReadableAssessmentYear(appliedCorrection.assessmentYear) : '—'],
          [tr('Circle', 'সার্কেল'), appliedCorrection.circle || '—'],
          [tr('Payment head', 'কর খাত'), appliedCorrection.headCode ? formatReadablePaymentHead(appliedCorrection.headCode, language) : '—'],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 break-words">
            <dt className="text-sm font-normal text-taxpay-muted">{label}</dt>
            <dd className="mt-1 text-sm font-normal text-[#172033]">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

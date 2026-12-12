import React from 'react';
import { TransactionPartyCell, TransactionSummaryCell } from '../../ui/TaxPayTransactionGrid';
import { formatCurrency } from '../../../services/numberFormat';
import { formatUiDateTime } from '../../../utils/timeFormat';
import type { ChallanReceipt, CorrectionRequest, Language } from '../../../types/tax';
import type { VisibleCorrection } from './helpers';

export const CorrectionHeadCell: React.FC<{ correction: VisibleCorrection; language: Language }> = ({ correction, language }) => (
  <TransactionSummaryCell
    language={language}
    values={[correction.currentHeadCode || (language === 'bn' ? 'সংশোধনের আবেদন' : 'Correction request')]}
    secondary={correction.ticketNo}
    reference={correction.challanNo}
  />
);

export const CorrectionDateCell: React.FC<{ correction: VisibleCorrection; language: Language }> = ({ correction, language }) => (
  <div className="space-y-1">
    <time dateTime={correction.requestDate}>
      {formatUiDateTime(correction.requestDate, language, { fallback: language === 'bn' ? 'তথ্য নেই' : 'Not recorded' })}
    </time>
    <p className="text-sm text-taxpay-muted">{correction.currentAssessmentYear}</p>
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
  const allocation = receipt?.allocationItems?.find((a) => correction.targetAllocationId && a.allocationId === correction.targetAllocationId);
  const amount = allocation
    ? allocation.amountMinor / 100
    : receipt && !receipt.allocationItems?.length
      ? receipt.totalAmount
      : receipt?.allocationItems?.length === 1
        ? receipt.allocationItems[0].amountMinor / 100
        : undefined;
  return <p className="font-semibold tabular-nums">{amount === undefined ? '—' : formatCurrency(amount, language)}</p>;
};

export const ApprovedCorrectionProjectionCard: React.FC<{
  language: Language;
  appliedCorrection: NonNullable<VisibleCorrection['appliedCorrection']>;
}> = ({ language, appliedCorrection }) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  return (
    <section data-testid="approved-correction-projection" className="mt-4 rounded-lg border border-taxpay-success/30 bg-taxpay-success/10 p-4">
      <h3 className="font-semibold">{tr('Approved correction details', 'অনুমোদিত সংশোধনের বিবরণ')}</h3>
      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        {[
          [tr('Assessment year', 'করবর্ষ'), appliedCorrection.assessmentYear || '—'],
          [tr('Circle', 'সার্কেল'), appliedCorrection.circle || '—'],
          [tr('Payment head', 'কর খাত'), appliedCorrection.headCode || '—'],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 break-words">
            <dt className="text-sm text-taxpay-muted">{label}</dt>
            <dd className="mt-1 text-sm">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

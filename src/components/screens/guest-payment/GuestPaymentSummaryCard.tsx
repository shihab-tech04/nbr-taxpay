import React from 'react';
import { CATEGORY_LABELS } from '../../../data/paymentHeads';
import type { V11_PAYMENT_OPTIONS } from '../../../data/v11PaymentOptions';
type V11PaymentOption = (typeof V11_PAYMENT_OPTIONS)[number];
import { parseGuestAmount } from '../../../services/guestAmount';
import type { Language, PaymentCategory } from '../../../types/tax';
import { PaymentLiveSummary } from '../../ui/PaymentFormLayout';
import {
  otherTaxAllocationHead,
  otherTaxAllocationTotal,
  type OtherTaxAllocation,
  type OtherTaxTaxpayer,
} from '../OtherTaxBatchComposer';

export interface GuestPaymentSummaryCardProps {
  language: Language;
  embedded: boolean;
  unifiedFlow: boolean;
  otherBatch: boolean;
  forSelf: boolean | null;
  step: 1 | 2 | 3 | 4;
  category: PaymentCategory;
  taxpayerTin: string;
  assessmentYear: string;
  selectedHeads: readonly V11PaymentOption[];
  selectedHead?: V11PaymentOption;
  summedAmount: number | null;
  totalAmount: number;
  batchAmount: number | null;
  v5EnteredAmountTotal: number | null;
  v5IncompleteAmounts: boolean;
  batchTaxpayers: readonly OtherTaxTaxpayer[];
  otherTaxLines: readonly OtherTaxAllocation[];
  activeCalculationLineId: string | null;
  onSelectBatchLine: (lineId: string) => void;
  previewHeadLabel: (head: V11PaymentOption | undefined) => string;
  otherTaxSummaryLineLabel: (line: OtherTaxAllocation, head?: V11PaymentOption) => string;
  amountRawForHead: (headId: number) => string;
}

export const GuestPaymentSummaryCard: React.FC<GuestPaymentSummaryCardProps> = ({
  language,
  embedded,
  unifiedFlow,
  otherBatch,
  forSelf,
  step,
  category,
  taxpayerTin,
  assessmentYear,
  selectedHeads,
  selectedHead,
  summedAmount,
  totalAmount,
  batchAmount,
  v5EnteredAmountTotal,
  v5IncompleteAmounts,
  batchTaxpayers,
  otherTaxLines,
  activeCalculationLineId,
  onSelectBatchLine,
  previewHeadLabel,
  otherTaxSummaryLineLabel,
  amountRawForHead,
}) => {
  if (otherBatch) {
    return (
      <PaymentLiveSummary
        language={language}
        hideService={embedded}
        compactTaxpayerView={unifiedFlow}
        progressiveHeads={unifiedFlow}
        activeEntryId={step === 2 && !unifiedFlow && forSelf === false ? activeCalculationLineId : undefined}
        onSelectEntry={step === 2 ? onSelectBatchLine : undefined}
        category={language === 'bn' ? 'অন্যান্য কর পরিশোধ' : 'Other Tax Payment'}
        categoryCode={category}
        tin={unifiedFlow || batchTaxpayers.length > 1 ? undefined : taxpayerTin}
        year={unifiedFlow ? undefined : otherTaxLines.length === 1 ? otherTaxLines[0].assessmentYear : undefined}
        amount={step === 1 ? (unifiedFlow ? 0 : null) : unifiedFlow ? v5EnteredAmountTotal : batchAmount}
        helpText={
          v5IncompleteAmounts && step > 1
            ? language === 'bn'
              ? 'শুধু পূরণ করা পরিমাণ যোগ করা হয়েছে। এগোনোর আগে সব নির্বাচিত খাতের পরিমাণ দিন।'
              : 'Total includes entered amounts only. Complete every selected head before continuing.'
            : undefined
        }
        groupedBreakdown={
          unifiedFlow || (step > 1 && batchTaxpayers.length > 1)
            ? batchTaxpayers.map((person, index) => {
                const lines = otherTaxLines.filter(line => line.taxpayerId === person.id);
                return {
                  id: person.id,
                  label: person.name.trim() || (language === 'bn' ? `করদাতা ${index + 1}` : `Taxpayer ${index + 1}`),
                  tin: person.tin,
                  countLabel: unifiedFlow
                    ? language === 'bn'
                      ? `${lines.length}টি পেমেন্ট লাইন`
                      : `${lines.length} payment ${lines.length === 1 ? 'line' : 'lines'}`
                    : undefined,
                  amount: unifiedFlow
                    ? sumGuestAmounts(lines.map(line => line.amount).filter(raw => parseGuestAmount(raw) !== null))
                    : lines.length
                      ? otherTaxAllocationTotal(lines)
                      : null,
                  entries: lines.map(line => {
                    const head = otherTaxAllocationHead(line.headId);
                    return {
                      id: line.id,
                      label: otherTaxSummaryLineLabel(line, head),
                      detail: line.assessmentYear,
                      value: otherTaxAllocationTotal([line]),
                    };
                  }),
                };
              })
            : undefined
        }
        breakdown={
          unifiedFlow || batchTaxpayers.length > 1
            ? undefined
            : otherTaxLines.map(line => {
                const head = otherTaxAllocationHead(line.headId);
                const person = batchTaxpayers.find(t => t.id === line.taxpayerId);
                return {
                  id: line.id,
                  label: otherTaxSummaryLineLabel(line, head),
                  detail: `${person?.name ? person.name + ' · ' : ''}${person?.tin || ''} · ${line.assessmentYear}`,
                  value: otherTaxAllocationTotal([line]),
                };
              })
        }
      />
    );
  }

  return (
    <PaymentLiveSummary
      language={language}
      hideService={embedded}
      compactTaxpayerView={unifiedFlow}
      category={language === 'bn' ? CATEGORY_LABELS[category]?.bn : CATEGORY_LABELS[category]?.en}
      categoryCode={category}
      tin={taxpayerTin}
      year={assessmentYear}
      head={selectedHeads.length === 1 ? previewHeadLabel(selectedHead) : undefined}
      amount={summedAmount}
      breakdown={
        step >= 3
          ? [
              ...(selectedHeads.length > 1
                ? selectedHeads.map(head => ({ label: previewHeadLabel(head), value: parseGuestAmount(amountRawForHead(head.id)) }))
                : [{ label: language === 'bn' ? 'পরিশোধের পরিমাণ' : 'Payment amount', value: totalAmount }]),
              { label: language === 'bn' ? 'সার্ভিস চার্জ' : 'Service charge', value: 0 },
            ]
          : selectedHeads.length > 1
            ? selectedHeads.map(head => ({ label: previewHeadLabel(head), value: parseGuestAmount(amountRawForHead(head.id)) }))
            : undefined
      }
    />
  );
};

function sumGuestAmounts(values: string[]): number | null {
  let total = 0;
  for (const raw of values) {
    const parsed = parseGuestAmount(raw);
    if (parsed === null) return null;
    total += parsed;
  }
  return Math.round(total * 100) / 100;
}

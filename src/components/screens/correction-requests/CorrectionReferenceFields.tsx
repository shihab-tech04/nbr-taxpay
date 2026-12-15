import React from 'react';
import { UiInput, UiSelect } from '../../ui/Controls';
import { formatCurrency } from '../../../services/numberFormat';
import type { ChallanReceipt, Language } from '../../../types/tax';
import {
  correctionReceiptDescription,
  formatCorrectionAllocationText,
  type FieldErrorMap,
  type HistoricalCorrectionReference,
} from './helpers';

export interface CorrectionReferenceFieldsProps {
  language: Language;
  busy: boolean;
  isReferenceLocked: boolean;
  isAllocationLocked: boolean;
  totalReferenceCount: number;
  referenceSearch: string;
  onReferenceSearchChange: (value: string) => void;
  selectedChallanNo: string;
  onSelectChallanNo: (value: string) => void;
  filteredHistorical: readonly HistoricalCorrectionReference[];
  filteredReceipts: readonly ChallanReceipt[];
  displayedTin: string;
  unavailablePlaceholder: string;
  requiresAllocation: boolean;
  allocationIndex: string;
  onAllocationIndexChange: (value: string) => void;
  indexedAllocations: Array<{
    allocation: NonNullable<ChallanReceipt['allocationItems']>[number];
    originalIndex: number;
  }>;
  allocations: NonNullable<ChallanReceipt['allocationItems']>;
  selectedHistorical: HistoricalCorrectionReference | undefined;
  fieldErrors: FieldErrorMap;
  challanRef: React.RefObject<HTMLSelectElement | null>;
  allocationRef: React.RefObject<HTMLSelectElement | null>;
}

export const CorrectionReferenceFields: React.FC<CorrectionReferenceFieldsProps> = ({
  language,
  busy,
  isReferenceLocked,
  isAllocationLocked,
  totalReferenceCount,
  referenceSearch,
  onReferenceSearchChange,
  selectedChallanNo,
  onSelectChallanNo,
  filteredHistorical,
  filteredReceipts,
  displayedTin,
  unavailablePlaceholder,
  requiresAllocation,
  allocationIndex,
  onAllocationIndexChange,
  indexedAllocations,
  allocations,
  selectedHistorical,
  fieldErrors,
  challanRef,
  allocationRef,
}) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);

  return (
    <fieldset className="taxpay-correction-group">
      <legend className="taxpay-correction-group__legend">{tr('Payment details', 'পরিশোধের বিবরণ')}</legend>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="correction-challan" className="block text-sm font-semibold text-taxpay-text mb-1">
            {tr('Payment reference *', 'পরিশোধের রেফারেন্স *')}
          </label>
          {!isReferenceLocked && totalReferenceCount > 5 && (
            <div className="mb-2">
              <UiInput
                type="search"
                value={referenceSearch}
                disabled={busy}
                onChange={(e) => onReferenceSearchChange(e.target.value)}
                aria-label={tr('Filter payment references', 'পরিশোধের রেফারেন্স খুঁজুন')}
                placeholder={tr('Filter by reference, service or year', 'রেফারেন্স, সেবা বা করবর্ষ দিয়ে খুঁজুন')}
              />
            </div>
          )}
          <UiSelect
            ref={challanRef}
            id="correction-challan"
            value={selectedChallanNo}
            aria-invalid={Boolean(fieldErrors.challan)}
            aria-describedby={fieldErrors.challan ? 'correction-challan-error' : undefined}
            onChange={(e) => onSelectChallanNo(e.target.value)}
            disabled={isReferenceLocked || busy}
          >
            {!selectedChallanNo && <option value="" disabled>{tr('Select a payment', 'পেমেন্ট নির্বাচন করুন')}</option>}
            {filteredHistorical.map((r) => (
              <option key={r.reference} value={r.reference}>
                {r.reference} — {r.title} — {formatCurrency(r.amount, language)} ({r.year})
              </option>
            ))}
            {filteredReceipts.map((r) => (
              <option key={r.paymentTransactionId || r.id || r.challanNo} value={r.challanNo}>
                {r.challanNo} — {correctionReceiptDescription(r, language)} — {formatCurrency(r.totalAmount, language)} ({r.assessmentYear})
              </option>
            ))}
          </UiSelect>
          {fieldErrors.challan && <p id="correction-challan-error" className="mt-1 text-sm font-semibold text-taxpay-error">{fieldErrors.challan}</p>}
        </div>

        <div className="min-w-0">
          <label htmlFor="correction-tin" className="block text-sm font-semibold text-taxpay-text mb-1">
            {tr('Taxpayer e-TIN', 'করদাতার ই-টিআইএন')}
          </label>
          <UiInput
            id="correction-tin"
            type="text"
            readOnly
            value={displayedTin}
            placeholder={unavailablePlaceholder}
            className="font-mono-plex"
          />
        </div>

        <div className="md:col-span-2 min-w-0">
          {requiresAllocation ? (
            <>
              <label htmlFor="correction-allocation" className="block text-sm font-semibold text-taxpay-text mb-1">
                {tr('Payment allocation *', 'পরিশোধের অংশ *')}
              </label>
              <UiSelect
                ref={allocationRef}
                id="correction-allocation"
                value={allocationIndex}
                disabled={busy || isAllocationLocked}
                aria-invalid={Boolean(fieldErrors.allocation)}
                aria-describedby={fieldErrors.allocation ? 'correction-allocation-error' : undefined}
                onChange={(e) => onAllocationIndexChange(e.target.value)}
              >
                <option value="">{tr('Select a payment allocation', 'পরিশোধের অংশ নির্বাচন করুন')}</option>
                {indexedAllocations.map(({ allocation: a, originalIndex }) => (
                  <option key={a.allocationId ?? originalIndex} value={originalIndex}>
                    {formatCorrectionAllocationText(a, language)}
                  </option>
                ))}
              </UiSelect>
              {fieldErrors.allocation && <p id="correction-allocation-error" className="mt-1 text-sm font-semibold text-taxpay-error">{fieldErrors.allocation}</p>}
            </>
          ) : allocations.length === 1 ? (
            <>
              <label htmlFor="correction-allocation" className="block text-sm font-semibold text-taxpay-text mb-1">
                {tr('Payment allocation', 'পরিশোধের অংশ')}
              </label>
              <UiInput
                id="correction-allocation"
                type="text"
                readOnly
                value={formatCorrectionAllocationText(allocations[0], language)}
              />
            </>
          ) : (
            <>
              <label htmlFor="correction-allocation" className="block text-sm font-semibold text-taxpay-text mb-1">
                {tr('Payment allocation', 'পরিশোধের অংশ')}
              </label>
              <UiInput
                id="correction-allocation"
                type="text"
                readOnly
                value=""
                placeholder={
                  selectedHistorical
                    ? tr('Not recorded — historical reference review only', 'তথ্য নেই — শুধু পুরনো রেফারেন্স পর্যালোচনা')
                    : tr('Not recorded — parent payment review only', 'তথ্য নেই — শুধু মূল পরিশোধ পর্যালোচনা')
                }
              />
            </>
          )}
        </div>
      </div>
    </fieldset>
  );
};

import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { UiButton, UiInput, UiSelect, UiTextarea } from '../../ui/Controls';
import { ASSESSMENT_YEARS } from '../../../data/mockData';
import { formatSourceHeadSection } from '../../../data/v11SourceHeads';
import { formatCurrency } from '../../../services/numberFormat';
import type { ChallanReceipt, Language } from '../../../types/tax';
import {
  activeProposedHeads,
  correctionReceiptDescription,
  formatCorrectionAllocationText,
  type FieldErrorMap,
  type HistoricalCorrectionReference,
} from './helpers';

export interface CorrectionRequestFormProps {
  formId: string;
  language: Language;
  embedded: boolean;
  serverMode: boolean;
  busy: boolean;
  submittedTicket: string | null;
  error: string;
  fieldErrors: FieldErrorMap;
  setFieldErrors: React.Dispatch<React.SetStateAction<FieldErrorMap>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  localCorrectionRequested: boolean;
  localCorrectionUnavailable: boolean;
  receiptPhase: 'loading' | 'ready' | 'error';
  selectedHistorical: HistoricalCorrectionReference | undefined;
  visibleHistorical: readonly HistoricalCorrectionReference[];
  visibleReceipts: readonly ChallanReceipt[];
  missingRouteReference: boolean;
  invalidContextualAllocation: boolean;
  onRetryReceipts: () => void;
  onCancel?: () => void;
  onViewRequests?: () => void;
  onSubmit: (e: React.FormEvent) => void;
  challanRef: React.RefObject<HTMLSelectElement | null>;
  allocationRef: React.RefObject<HTMLSelectElement | null>;
  proposedYearRef: React.RefObject<HTMLSelectElement | null>;
  reasonRef: React.RefObject<HTMLTextAreaElement | null>;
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
  currentAY: string;
  proposedAY: string;
  onProposedAYChange: (value: string) => void;
  currentCircle: string;
  proposedCircle: string;
  onProposedCircleChange: (value: string) => void;
  currentHeadCode: string;
  currentHeadName: string;
  proposedHeadCode: string;
  onProposedHeadCodeChange: (value: string) => void;
  proposalsDisabled: boolean;
  reason: string;
  onReasonChange: (value: string) => void;
  reasonCharCount: number;
  reasonMaxLength: number;
  saveAction: React.ReactNode;
}

export const CorrectionRequestForm: React.FC<CorrectionRequestFormProps> = ({
  formId,
  language,
  embedded,
  serverMode,
  busy,
  submittedTicket,
  error,
  fieldErrors,
  setFieldErrors,
  setError,
  localCorrectionRequested,
  localCorrectionUnavailable,
  receiptPhase,
  selectedHistorical,
  visibleHistorical,
  visibleReceipts,
  missingRouteReference,
  invalidContextualAllocation,
  onRetryReceipts,
  onCancel,
  onViewRequests,
  onSubmit,
  challanRef,
  allocationRef,
  proposedYearRef,
  reasonRef,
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
  currentAY,
  proposedAY,
  onProposedAYChange,
  currentCircle,
  proposedCircle,
  onProposedCircleChange,
  currentHeadCode,
  currentHeadName,
  proposedHeadCode,
  onProposedHeadCodeChange,
  proposalsDisabled,
  reason,
  onReasonChange,
  reasonCharCount,
  reasonMaxLength,
  saveAction,
}) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);

  return (
    <div className={embedded ? 'w-full min-w-0' : 'bg-white border border-taxpay-border rounded-xl p-6 shadow-sm'}>
      {!embedded && (
        <h2 className="text-lg font-semibold text-taxpay-text mb-4">
          {tr('Request payment correction', 'পরিশোধ সংশোধনের আবেদন')}
        </h2>
      )}
      {submittedTicket && (
        <div role="status" className="mb-4 p-3 rounded-lg border border-taxpay-border bg-taxpay-light space-y-1">
          <div className="flex items-center gap-2 font-bold text-sm text-taxpay-success">
            <CheckCircle2 className="w-5 h-5 text-taxpay-success" />
            <span className="break-all">
              {serverMode ? tr('Request recorded:', 'আবেদন নথিভুক্ত:') : tr('Request saved locally:', 'স্থানীয় খসড়া সংরক্ষিত:')} {submittedTicket}
            </span>
          </div>
          <p className="text-sm text-taxpay-success">
            {serverMode
              ? tr('Request recorded. Check the register for Office delivery and review status. No payment amount or ledger changed.', 'আবেদন নথিভুক্ত। অফিসে প্রেরণ ও পর্যালোচনার অবস্থা তালিকায় দেখুন। পরিশোধের পরিমাণ বা লেজার পরিবর্তিত হয়নি।')
              : tr('Not submitted to NBR or an official review queue.', 'এনবিআর বা অফিসের পর্যালোচনায় জমা হয়নি।')}
          </p>
          {embedded && onViewRequests && (
            <UiButton variant="outline" onClick={onViewRequests}>
              {tr('View correction requests', 'সংশোধনের আবেদন দেখুন')}
            </UiButton>
          )}
        </div>
      )}

      {error && (
        <div id="correction-form-error" role="alert" className="mb-4 p-3 rounded-lg bg-taxpay-error/10 border border-taxpay-error/30 text-taxpay-error text-sm">
          {error}
        </div>
      )}

      {localCorrectionRequested && localCorrectionUnavailable ? (
        <p role="alert" className="rounded-lg border border-taxpay-error/30 bg-taxpay-error/10 p-4 text-sm text-taxpay-error">
          {tr('The selected received payment is no longer available in this demo account. Return to Received payments and reopen it.', 'এই ডেমো অ্যাকাউন্টে নির্বাচিত প্রাপ্ত পেমেন্টটি আর পাওয়া যাচ্ছে না। প্রাপ্ত পেমেন্টে ফিরে গিয়ে আবার খুলুন।')}
        </p>
      ) : serverMode && receiptPhase === 'loading' && !selectedHistorical ? (
        <p role="status" className="text-sm">{tr('Loading payment records…', 'পেমেন্ট রেকর্ড লোড হচ্ছে…')}</p>
      ) : serverMode && receiptPhase === 'error' && !selectedHistorical && !visibleHistorical.length ? (
        <div role="alert" className="space-y-2 text-sm">
          <p>{tr('Payment records could not be loaded.', 'পেমেন্ট রেকর্ড লোড করা যায়নি।')}</p>
          <UiButton variant="outline" type="button" onClick={onRetryReceipts}>
            {tr('Retry', 'আবার চেষ্টা করুন')}
          </UiButton>
        </div>
      ) : missingRouteReference ? (
        <div role="alert" className="rounded-lg border border-taxpay-error/30 bg-taxpay-error/10 p-4 text-sm text-taxpay-error space-y-2">
          <p>{tr('The selected payment reference is unavailable for correction in this account.', 'নির্বাচিত পরিশোধের রেফারেন্সটি এই অ্যাকাউন্টে সংশোধনের জন্য পাওয়া যায়নি।')}</p>
          {onCancel && <UiButton type="button" variant="outline" onClick={onCancel}>{tr('Close', 'বন্ধ করুন')}</UiButton>}
        </div>
      ) : invalidContextualAllocation ? (
        <div role="alert" className="rounded-lg border border-taxpay-error/30 bg-taxpay-error/10 p-4 text-sm text-taxpay-error space-y-2">
          <p>{tr('The selected payment allocation is unavailable for correction in this account.', 'নির্বাচিত পরিশোধের অংশটি এই অ্যাকাউন্টে সংশোধনের জন্য পাওয়া যায়নি।')}</p>
          {onCancel && <UiButton type="button" variant="outline" onClick={onCancel}>{tr('Close', 'বন্ধ করুন')}</UiButton>}
        </div>
      ) : visibleReceipts.length || visibleHistorical.length ? (
        <form id={formId} onSubmit={onSubmit} className="taxpay-correction-form space-y-5 text-base" aria-busy={busy} data-testid="correction-request-form" noValidate>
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

          <fieldset className="taxpay-correction-group">
            <legend className="taxpay-correction-group__legend">{tr('Requested changes', 'প্রস্তাবিত সংশোধন')}</legend>
            <p className="text-sm text-taxpay-muted mb-3">
              {tr('Change at least one value. Leave the other fields unchanged.', 'অন্তত একটি তথ্য সংশোধন করুন। অন্য তথ্য অপরিবর্তিত রাখুন।')}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="correction-current-year" className="block text-sm font-semibold text-taxpay-text mb-1">
                  {tr('Current assessment year', 'বর্তমান করবর্ষ')}
                </label>
                <UiInput id="correction-current-year" type="text" value={currentAY} placeholder={unavailablePlaceholder} readOnly />
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-proposed-year" className="block text-sm font-semibold text-taxpay-dark mb-1">
                  {tr('Proposed assessment year', 'প্রস্তাবিত করবর্ষ')}
                </label>
                <UiSelect
                  ref={proposedYearRef}
                  id="correction-proposed-year"
                  value={proposedAY}
                  disabled={proposalsDisabled}
                  aria-invalid={Boolean(fieldErrors.proposals)}
                  aria-describedby={fieldErrors.proposals ? 'correction-proposals-error' : undefined}
                  onChange={(e) => {
                    onProposedAYChange(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, proposals: undefined }));
                    setError('');
                  }}
                >
                  <option value="">{tr('No change', 'পরিবর্তন নেই')}</option>
                  {ASSESSMENT_YEARS.map((ay) => (
                    <option key={ay} value={ay}>{ay}</option>
                  ))}
                </UiSelect>
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-current-circle" className="block text-sm font-semibold text-taxpay-text mb-1">
                  {tr('Current circle', 'বর্তমান সার্কেল')}
                </label>
                <UiInput id="correction-current-circle" type="text" value={currentCircle} placeholder={unavailablePlaceholder} readOnly />
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-proposed-circle" className="block text-sm font-semibold text-taxpay-dark mb-1">
                  {tr('Proposed circle', 'প্রস্তাবিত সার্কেল')}
                </label>
                <UiInput
                  id="correction-proposed-circle"
                  type="text"
                  maxLength={120}
                  value={proposedCircle}
                  placeholder={tr('No change', 'পরিবর্তন নেই')}
                  disabled={proposalsDisabled}
                  aria-invalid={Boolean(fieldErrors.proposals)}
                  aria-describedby={fieldErrors.proposals ? 'correction-proposals-error' : undefined}
                  onChange={(e) => {
                    onProposedCircleChange(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, proposals: undefined }));
                    setError('');
                  }}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-current-head" className="block text-sm font-semibold text-taxpay-text mb-1">
                  {tr('Current payment head', 'বর্তমান কর খাত')}
                </label>
                <UiInput
                  id="correction-current-head"
                  type="text"
                  value={currentHeadCode}
                  placeholder={unavailablePlaceholder}
                  readOnly
                  className="font-mono-plex"
                  aria-describedby={currentHeadName ? 'correction-current-head-name' : undefined}
                />
                {currentHeadName && <p id="correction-current-head-name" className="mt-1 text-sm text-taxpay-muted break-words">{currentHeadName}</p>}
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-proposed-head" className="block text-sm font-semibold text-taxpay-dark mb-1">
                  {tr('Proposed payment head', 'প্রস্তাবিত কর খাত')}
                </label>
                <UiSelect
                  id="correction-proposed-head"
                  value={proposedHeadCode}
                  disabled={proposalsDisabled}
                  aria-invalid={Boolean(fieldErrors.proposals)}
                  aria-describedby={[!serverMode ? 'correction-proposed-head-note' : '', fieldErrors.proposals ? 'correction-proposals-error' : ''].filter(Boolean).join(' ') || undefined}
                  onChange={(e) => {
                    onProposedHeadCodeChange(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, proposals: undefined }));
                    setError('');
                  }}
                >
                  <option value="">{tr('No change', 'পরিবর্তন নেই')}</option>
                  {activeProposedHeads.map((head) => (
                    <option key={head.id} value={head.economicCode}>
                      {formatSourceHeadSection(head.economicCode, 'economic-code')} — {language === 'bn' ? head.nameBn : head.nameEn}
                    </option>
                  ))}
                </UiSelect>
                {!serverMode && (
                  <p id="correction-proposed-head-note" className="mt-1 text-sm text-taxpay-muted">
                    {tr('Sample catalogue options (unverified in local mode).', 'নমুনা কর খাতের তালিকা (স্থানীয় মোডে যাচাই হয়নি)।')}
                  </p>
                )}
              </div>
            </div>
            {fieldErrors.proposals && <p id="correction-proposals-error" className="mt-2 text-sm font-semibold text-taxpay-error">{fieldErrors.proposals}</p>}
          </fieldset>

          <fieldset className="taxpay-correction-group">
            <legend className="taxpay-correction-group__legend">{tr('Reason and supporting evidence', 'কারণ ও সমর্থনকারী প্রমাণ')}</legend>
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                <label htmlFor="correction-reason" className="block text-sm font-semibold text-taxpay-text">
                  {tr('Reason for correction *', 'সংশোধনের কারণ *')}
                </label>
                <span className="text-sm text-taxpay-muted tabular-nums">
                  {language === 'bn'
                    ? `${reasonCharCount.toLocaleString('bn-BD')}/${reasonMaxLength.toLocaleString('bn-BD')} অক্ষর`
                    : `${reasonCharCount}/${reasonMaxLength} characters`}
                </span>
              </div>
              <UiTextarea
                ref={reasonRef}
                id="correction-reason"
                rows={3}
                maxLength={reasonMaxLength}
                disabled={busy}
                placeholder={tr('Explain the error and provide any supporting evidence.', 'ভুলের কারণ ও সমর্থনকারী প্রমাণের বিবরণ লিখুন।')}
                value={reason}
                aria-invalid={Boolean(fieldErrors.reason)}
                aria-describedby={['correction-reason-hint', fieldErrors.reason ? 'correction-reason-error' : ''].filter(Boolean).join(' ')}
                onChange={(e) => {
                  onReasonChange(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, reason: undefined }));
                  setError('');
                }}
              />
              <p id="correction-reason-hint" className="mt-1 text-sm text-taxpay-muted">
                {serverMode ? tr('10–1,000 characters.', '১০–১,০০০ অক্ষর।') : tr('10–450 characters in local mode.', 'স্থানীয় মোডে ১০–৪৫০ অক্ষর।')}
              </p>
              {fieldErrors.reason && <p id="correction-reason-error" className="mt-1 text-sm font-semibold text-taxpay-error">{fieldErrors.reason}</p>}
            </div>
          </fieldset>

          {selectedHistorical && (
            <p role="note" className="text-sm text-taxpay-muted">
              {tr('Historical simulated reference: no verified receipt, circle or payment-head code is available. Office can review the request; no payment or tax credit is changed.', 'পুরনো সিমুলেটেড রেফারেন্স: যাচাইকৃত চালান, সার্কেল বা কর খাতের কোড নেই। অফিস আবেদন পর্যালোচনা করতে পারবে; কোনো পেমেন্ট বা কর ক্রেডিট পরিবর্তিত হবে না।')}
            </p>
          )}
          <p className="text-sm text-taxpay-muted">
            {serverMode
              ? tr('This payment is simulated. Submitting a correction request does not change the original payment.', 'এটি একটি সিমুলেটেড পরিশোধ। সংশোধনের আবেদন জমা দিলে মূল পরিশোধ পরিবর্তিত হবে না।')
              : tr('Saved locally in this browser only. This does not submit a correction request to the Office.', 'শুধু এই ব্রাউজারে স্থানীয়ভাবে সংরক্ষিত হবে। এটি অফিসে জমা হবে না।')}
          </p>
          {!embedded && <div className="flex justify-end">{saveAction}</div>}
        </form>
      ) : (
        <p role="status" className="rounded-lg border border-taxpay-border bg-taxpay-surface-subtle p-4 text-sm text-taxpay-muted">
          {tr('No payment records are available for correction.', 'সংশোধনের জন্য কোনো পেমেন্ট রেকর্ড নেই।')}
        </p>
      )}
    </div>
  );
};

import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { UiButton, UiTextarea } from '../../ui/Controls';
import type { ChallanReceipt, Language } from '../../../types/tax';
import {
  type FieldErrorMap,
  type HistoricalCorrectionReference,
} from './helpers';
import { CorrectionReferenceFields } from './CorrectionReferenceFields';
import { CorrectionProposedFields } from './CorrectionProposedFields';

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
          <CorrectionReferenceFields
            language={language}
            busy={busy}
            isReferenceLocked={isReferenceLocked}
            isAllocationLocked={isAllocationLocked}
            totalReferenceCount={totalReferenceCount}
            referenceSearch={referenceSearch}
            onReferenceSearchChange={onReferenceSearchChange}
            selectedChallanNo={selectedChallanNo}
            onSelectChallanNo={onSelectChallanNo}
            filteredHistorical={filteredHistorical}
            filteredReceipts={filteredReceipts}
            displayedTin={displayedTin}
            unavailablePlaceholder={unavailablePlaceholder}
            requiresAllocation={requiresAllocation}
            allocationIndex={allocationIndex}
            onAllocationIndexChange={onAllocationIndexChange}
            indexedAllocations={indexedAllocations}
            allocations={allocations}
            selectedHistorical={selectedHistorical}
            fieldErrors={fieldErrors}
            challanRef={challanRef}
            allocationRef={allocationRef}
          />

          <CorrectionProposedFields
            language={language}
            serverMode={serverMode}
            unavailablePlaceholder={unavailablePlaceholder}
            currentAY={currentAY}
            proposedAY={proposedAY}
            onProposedAYChange={onProposedAYChange}
            currentCircle={currentCircle}
            proposedCircle={proposedCircle}
            onProposedCircleChange={onProposedCircleChange}
            currentHeadCode={currentHeadCode}
            currentHeadName={currentHeadName}
            proposedHeadCode={proposedHeadCode}
            onProposedHeadCodeChange={onProposedHeadCodeChange}
            proposalsDisabled={proposalsDisabled}
            fieldErrors={fieldErrors}
            setFieldErrors={setFieldErrors}
            setError={setError}
            proposedYearRef={proposedYearRef}
          />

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

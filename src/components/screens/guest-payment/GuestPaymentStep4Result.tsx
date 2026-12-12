import React from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowRight, Building2, CheckCircle, FileText, LoaderCircle } from 'lucide-react';
import type { OtherTaxBatch } from '../../../services/otherTaxBatchSubmission';
import { confirmedBatchReceipts } from '../../../services/otherTaxBatchSubmission';
import { formatCurrency } from '../../../services/numberFormat';
import { maskTinForDisplay } from '../../../services/tinDisplay';
import type { PaymentReuse } from '../../../services/paymentReuse';
import { activePreviewSession } from '../../../services/previewAccountSession';
import type { ChallanReceipt, PaymentCategory } from '../../../types/tax';
import { ReceiptView } from '../../common/ReceiptView';
import { PaymentJourneyFooter } from '../../ui/PaymentJourneyFooter';
import {
  PaymentConfirmationHeading,
  PaymentConfirmationLayout,
  PaymentConfirmationOverview,
  WalkInChallanAction,
  WalkInResultBenefits,
} from '../../ui/UnifiedPaymentStages';
import { otherTaxAllocationHead } from '../OtherTaxBatchComposer';
import { ONLINE_LIFECYCLE, statusLabels, type LifecycleStage, type PaymentPhase } from './constants';
import { reuseRecordedPayment } from '../../../services/paymentReuse';

interface GuestPaymentStep4ResultProps {
  language: 'en' | 'bn';
  embedded: boolean;
  unifiedFlow: boolean;
  signedInAccount: boolean;
  category: PaymentCategory;
  paymentPhase: PaymentPhase;
  isProcessing: boolean;
  simulateDecline: boolean;
  officeMirrorPending: boolean;
  paymentValidationBlocked: boolean;
  paymentStorageWarning: boolean;
  errorMessage: string;
  lifecycleStages: LifecycleStage[];
  attemptReceipt: ChallanReceipt | null;
  createdReceipt: ChallanReceipt | null;
  selectedWalkInReceipt: ChallanReceipt | null;
  batchAttempt: OtherTaxBatch | null;
  hasPendingStory: boolean;
  hasPendingBatchAttempt: boolean;
  totalAmount: number;
  showReceiptDetails: boolean;
  skipPostPaymentLogin: boolean;
  authenticatedUserId: string | null;
  previewAccountId: string | null;
  signedInProfileTin: string | null;
  modalFooterTarget: HTMLElement | null;
  anotherPaymentLabel: string;
  onSetShowReceiptDetails: (show: boolean) => void;
  onSetSelectedWalkInReceipt: (receipt: ChallanReceipt | null) => void;
  onSetCreatedReceipt: (receipt: ChallanReceipt | null) => void;
  onSetSkipPostPaymentLogin: (skip: boolean) => void;
  onWalkInSignIn: () => void;
  onStartPaymentReuse: (reuse: PaymentReuse) => void;
  onApplyForCorrection: (receipt: ChallanReceipt) => void;
  onSimulateBankSettlement: () => void;
  onRetryPayment: () => void;
  onRetryOfficeSync: () => void;
  onStartAnotherBatch: () => void;
}

export const GuestPaymentStep4Result: React.FC<GuestPaymentStep4ResultProps> = ({
  language,
  embedded,
  unifiedFlow,
  signedInAccount,
  category,
  paymentPhase,
  isProcessing,
  simulateDecline,
  officeMirrorPending,
  paymentValidationBlocked,
  paymentStorageWarning,
  errorMessage,
  lifecycleStages,
  attemptReceipt,
  createdReceipt,
  selectedWalkInReceipt,
  batchAttempt,
  hasPendingStory,
  hasPendingBatchAttempt,
  totalAmount,
  showReceiptDetails,
  skipPostPaymentLogin,
  authenticatedUserId,
  previewAccountId,
  signedInProfileTin,
  modalFooterTarget,
  anotherPaymentLabel,
  onSetShowReceiptDetails,
  onSetSelectedWalkInReceipt,
  onSetCreatedReceipt,
  onSetSkipPostPaymentLogin,
  onWalkInSignIn,
  onStartPaymentReuse,
  onApplyForCorrection,
  onSimulateBankSettlement,
  onRetryPayment,
  onRetryOfficeSync,
  onStartAnotherBatch,
}) => {
  const completed = paymentPhase === 'settled';
  const bankPending = paymentPhase === 'pending-bank';
  const declined = paymentPhase === 'failed';
  const syncPending = declined && hasPendingStory && !simulateDecline && !batchAttempt && !paymentValidationBlocked;
  const batchOfficeRetry = Boolean(
    hasPendingBatchAttempt && batchAttempt?.phase === 'COMPLETE' &&
      batchAttempt.items.some(item => item.officeMirrorPending === true),
  );
  const canRetryOfficeSync = hasPendingStory || batchOfficeRetry;
  const referenceReady = lifecycleStages.includes('ACS_REFERENCE_CREATED');
  const confirmedReceipts = batchAttempt ? confirmedBatchReceipts(batchAttempt) : [];
  const shownTotal = batchAttempt ? batchAttempt.amountMinor / 100 : attemptReceipt?.totalAmount ?? totalAmount;
  const currentOwner = authenticatedUserId ??
    (previewAccountId && activePreviewSession()?.profileId === previewAccountId ? previewAccountId : null);

  let repeatCopy: PaymentReuse | null = null;
  if (completed && currentOwner && createdReceipt?.paymentTransactionId) {
    const originals = batchAttempt ? confirmedReceipts : [createdReceipt];
    try {
      repeatCopy = reuseRecordedPayment(
        originals,
        currentOwner,
        signedInProfileTin,
        createdReceipt.batchId ?? createdReceipt.paymentTransactionId,
      );
    } catch { /* Incomplete or mixed original stays read-only. */ }
  }

  if (showReceiptDetails && createdReceipt) {
    return (
      <div lang={language} className={`payment-receipt-details ${embedded ? 'payment-flow-embedded payment-flow-embedded--receipt' : ''}`}>
        <ReceiptView
          receipt={selectedWalkInReceipt ?? createdReceipt}
          embedded={embedded}
          onBack={() => onSetShowReceiptDetails(false)}
          compactWalkInLayout={embedded}
          postReceiptInvitation={
            !unifiedFlow && embedded && completed && !officeMirrorPending && !signedInAccount && !skipPostPaymentLogin ? (
              <aside className="walkin-postpayment-login no-print" data-testid="walkin-postpayment-login" aria-label={language === 'bn' ? 'ঐচ্ছিক লগইন' : 'Optional login'}>
                <div className="walkin-postpayment-login__copy">
                  <strong>{language === 'bn' ? 'আপনার পেমেন্ট রেকর্ড পরে দেখতে চান?' : 'Want easier access to your payment history?'}</strong>
                  <p>{language === 'bn'
                    ? 'লগইন করে পেমেন্টের ইতিহাস, সংরক্ষিত চালান, উপলব্ধ রসিদ ও আগের রেকর্ড দেখতে পারবেন। এই ওয়াক-ইন রসিদ স্বয়ংক্রিয়ভাবে কোনো অ্যাকাউন্টে যুক্ত হবে না।'
                    : 'Log in to access payment history, saved challans, available receipts and previous records. This walk-in receipt is not automatically linked to an account.'}</p>
                </div>
                <div className="walkin-postpayment-login__actions">
                  <button type="button" className="walkin-postpayment-login__signin" onClick={onWalkInSignIn}>
                    {language === 'bn' ? 'লগইন' : 'Log in'} <ArrowRight size={16} aria-hidden="true" />
                  </button>
                  <button type="button" className="walkin-postpayment-login__skip" onClick={() => onSetSkipPostPaymentLogin(true)}>
                    {language === 'bn' ? 'লগইন ছাড়াই চালিয়ে যান' : 'Continue without login'}
                  </button>
                </div>
              </aside>
            ) : undefined
          }
          transactionActions={Boolean(completed && currentOwner && createdReceipt.paymentTransactionId)}
          onPayAgain={repeatCopy ? () => { onSetShowReceiptDetails(false); onStartPaymentReuse(repeatCopy!); } : undefined}
          onApplyForCorrection={completed && currentOwner ? () => { onSetShowReceiptDetails(false); onApplyForCorrection(createdReceipt); } : undefined}
        />
      </div>
    );
  }

  const retryButtonText = batchAttempt
    ? (language === 'bn' ? 'অপেক্ষমাণ রেকর্ডে আবার চেষ্টা' : 'Retry pending records')
    : syncPending
      ? (language === 'bn' ? 'পেমেন্ট নিশ্চিতকরণ আবার চেষ্টা' : 'Retry payment confirmation')
      : paymentValidationBlocked
        ? (hasPendingBatchAttempt
            ? (language === 'bn' ? 'তালিকা সংশোধন করে আবার চেষ্টা করুন' : 'Retry after updating the saved list')
            : (language === 'bn' ? 'পেমেন্টের তথ্য দেখুন' : 'Review payment details'))
        : (language === 'bn' ? 'অন্য পদ্ধতিতে চেষ্টা করুন' : (embedded ? 'Try another method' : 'Try another payment method'));

  return (
    <div lang={language} className={`space-y-5 ${embedded ? 'payment-flow-embedded payment-flow-embedded--receipt' : ''} ${language === 'bn' ? 'font-bengali' : ''}`}>
      <PaymentConfirmationLayout>
        <PaymentConfirmationHeading
          state={syncPending || bankPending ? 'pending' : declined ? 'failed' : completed ? 'complete' : 'running'}
          icon={isProcessing ? <LoaderCircle className="animate-spin" size={22} /> : declined ? <AlertCircle size={22} /> : bankPending ? <Building2 size={22} /> : <CheckCircle size={22} />}
        >
          {declined && batchAttempt ? (language === 'bn' ? 'পেমেন্ট রেকর্ড অপেক্ষমাণ' : 'Payment records pending')
            : syncPending ? (language === 'bn' ? 'সিমুলেশন নিশ্চিতকরণ অপেক্ষমাণ' : 'Simulation confirmation pending')
            : declined && paymentValidationBlocked ? (language === 'bn' ? 'পেমেন্টের তথ্য সংশোধন করুন' : 'Review payment information')
            : declined ? (language === 'bn' ? 'পরিশোধের অনুরোধ প্রত্যাখ্যাত' : 'Payment request declined')
            : bankPending ? (language === 'bn' ? 'ব্যাংকের জন্য পরিশোধ-স্লিপ প্রস্তুত' : 'Bank payment slip ready')
            : completed ? officeMirrorPending ? (language === 'bn' ? 'সিমুলেশন সংরক্ষিত — অফিস সমন্বয় অপেক্ষমাণ' : 'Simulation saved — Office sync pending') : (language === 'bn' ? 'পেমেন্ট রেকর্ড সংরক্ষিত' : 'Payment record saved')
            : (language === 'bn' ? 'পরিশোধ প্রক্রিয়াধীন…' : 'Processing payment…')}
        </PaymentConfirmationHeading>
        <PaymentConfirmationOverview language={language} amount={formatCurrency(shownTotal, language)}>
          {batchAttempt
            ? <div><p className="text-sm text-taxpay-muted">{language === 'bn' ? 'সংরক্ষিত রেকর্ড' : 'Records saved'}</p><p><strong>{confirmedReceipts.length} / {batchAttempt.items.length}</strong></p></div>
            : <div><span>{language === 'bn' ? 'পেমেন্ট রেফারেন্স' : 'Payment reference'}</span><strong className="payment-lifecycle__reference-value">{referenceReady ? attemptReceipt?.challanNo : (language === 'bn' ? 'তৈরি হচ্ছে…' : 'Being generated…')}</strong></div>}
        </PaymentConfirmationOverview>
        <details className="payment-lifecycle__progress-detail" open={!completed && !bankPending && !declined}>
          <summary>{language === 'bn' ? 'পেমেন্টের অগ্রগতি ও রেফারেন্স' : 'Payment progress and references'} {!completed && <span>{lifecycleStages.length} / {ONLINE_LIFECYCLE.length}</span>}</summary>
          <div className="payment-lifecycle__details">
            {!batchAttempt && (
              <dl className="payment-lifecycle__references">
                <div><dt>{language === 'bn' ? 'কর ইভেন্ট আইডি' : 'Tax event ID'}</dt><dd>{attemptReceipt?.taxEventId || '—'}</dd></div>
                <div><dt>{language === 'bn' ? 'পেমেন্ট ট্রানজেকশন আইডি' : 'Payment transaction ID'}</dt><dd>{attemptReceipt?.paymentTransactionId || '—'}</dd></div>
                <div><dt>{language === 'bn' ? 'পেমেন্ট রেফারেন্স' : 'Payment reference'}</dt><dd>{referenceReady ? attemptReceipt?.challanNo : (language === 'bn' ? 'তৈরি হচ্ছে…' : 'Being generated…')}</dd></div>
                <div><dt>{language === 'bn' ? 'মোট অর্থ' : 'Amount'}</dt><dd>{formatCurrency(shownTotal, language)}</dd></div>
              </dl>
            )}
            <ol className="payment-lifecycle__timeline" aria-label={language === 'bn' ? 'পরিশোধের অবস্থা' : 'Payment lifecycle'} aria-live="polite" data-testid="payment-lifecycle">
              {lifecycleStages.map((status, index) => (
                <li key={`${status}-${index}`} className={status === 'FAILED' ? 'payment-lifecycle__event--failed' : ''}>
                  <span className="payment-lifecycle__event-dot" aria-hidden="true">{status === 'FAILED' ? '!' : '✓'}</span>
                  <span>
                    {status === 'CREDITED' && category === 'SOURCE_TAX_DEPOSIT'
                      ? (language === 'bn' ? 'eTDS বরাদ্দ বা কর ক্রেডিট নিশ্চিত হয়নি' : 'eTDS allocation and tax credit not confirmed')
                      : statusLabels[status][language]}
                  </span>
                </li>
              ))}
              {isProcessing && <li className="payment-lifecycle__waiting"><span className="payment-lifecycle__event-dot" aria-hidden="true">·</span>{language === 'bn' ? 'পরবর্তী নিশ্চিতকরণের অপেক্ষায়…' : 'Waiting for the next confirmation…'}</li>}
            </ol>
          </div>
        </details>
        {batchAttempt && (
          <section aria-label={language === 'bn' ? 'পেমেন্ট রেকর্ড' : 'Payment records'} className="mt-4 space-y-3 px-4 sm:px-5" data-testid="other-tax-batch-results">
            <h3 className="font-semibold">{language === 'bn' ? 'প্রতিটি পরিশোধের বিবরণ' : 'Individual payment records'}</h3>
            <ul className="space-y-2 list-none p-0 m-0">
              {batchAttempt.items.map(item => {
                const itemReceipt = confirmedReceipts.find(record => record.paymentTransactionId === item.confirmedId);
                const head = otherTaxAllocationHead(item.receipt.items[0].headId);
                return (
                  <li key={item.sourceId} className="rounded-lg border border-taxpay-border p-3" data-testid="other-tax-batch-result">
                    <p className="font-semibold break-words">{maskTinForDisplay(item.receipt.taxpayerTin)} · {item.receipt.assessmentYear}</p>
                    <p>{language === 'bn' ? head?.nameBn || head?.nameEn : head?.nameEn} · {formatCurrency(item.receipt.totalAmount, language)}</p>
                    <p className="break-all text-sm">{language === 'bn' ? 'রেফারেন্স' : 'Reference'}: {item.receipt.challanNo}</p>
                    <p className="text-sm">{itemReceipt ? (language === 'bn' ? 'রেকর্ড সংরক্ষিত' : 'Record saved') : (language === 'bn' ? 'অপেক্ষমাণ' : 'Pending')}</p>
                    {itemReceipt && (
                      <button
                        type="button"
                        className="payment-lifecycle__secondary mt-2 inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary"
                        aria-label={language === 'bn'
                          ? `${maskTinForDisplay(item.receipt.taxpayerTin)}, ${head?.nameBn || head?.nameEn}, ${item.receipt.assessmentYear}-এর রসিদ দেখুন`
                          : `View payment certificate for ${maskTinForDisplay(item.receipt.taxpayerTin)}, ${head?.nameEn}, ${item.receipt.assessmentYear}`}
                        onClick={() => { onSetCreatedReceipt(itemReceipt); onSetShowReceiptDetails(true); }}
                      >
                        {language === 'bn' ? 'পেমেন্ট সনদ দেখুন' : 'View payment certificate'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {bankPending && (
          <div className="payment-lifecycle__result payment-lifecycle__result--pending">
            <FileText size={21} aria-hidden="true" />
            <div>
              <strong>{language === 'bn' ? 'এটি এখনো পরিশোধিত কর নয়' : 'This is not tax paid yet'}</strong>
              <p>{language === 'bn' ? 'ব্যাংক নিষ্পত্তি ও কর ক্রেডিট নিশ্চিত হয়নি।' : 'Bank settlement and tax credit are not confirmed.'}</p>
            </div>
          </div>
        )}
        {paymentStorageWarning && (
          <p role="status" data-testid="payment-storage-warning" className="mx-4 my-3 rounded-lg border border-taxpay-border bg-taxpay-light p-3 text-sm text-taxpay-dark">
            {language === 'bn'
              ? 'ব্রাউজার স্টোরেজ ব্যবহার করা যাচ্ছে না। এই ট্যাব খোলা রাখুন; বন্ধ বা রিফ্রেশ করলে অপেক্ষমাণ অনুরোধটি আবার উদ্ধার করা যাবে না। একই রেফারেন্স দিয়ে আবার চেষ্টা করুন।'
              : 'Browser storage is unavailable. Keep this tab open: reloading or closing it prevents recovery of this pending request. Retry using the same reference.'}
          </p>
        )}
        {bankPending && errorMessage && <p role="alert">{errorMessage}</p>}
        {completed && officeMirrorPending && errorMessage && <p role="alert">{errorMessage}</p>}
        {declined && (
          <div className="payment-lifecycle__result payment-lifecycle__result--failed">
            <AlertCircle size={20} aria-hidden="true" />
            <p>{errorMessage || (language === 'bn' ? 'পেমেন্ট মাধ্যমটি অনুরোধ প্রত্যাখ্যান করেছে। অন্য পদ্ধতিতে আবার চেষ্টা করুন।' : 'The payment channel declined the request. You can retry with another method.')}</p>
          </div>
        )}
        {completed && (
          <div className="payment-lifecycle__result payment-lifecycle__result--complete">
            <FileText size={18} aria-hidden="true" />
            <p>{officeMirrorPending
              ? (language === 'bn' ? 'সিমুলেশন TaxPay ডাটাবেসে সংরক্ষিত। অফিস সমন্বয় অপেক্ষমাণ; এটি প্রকৃত কর পরিশোধ নয়।' : 'Simulation saved in TaxPay SQL. Office synchronization is pending; this is not a real tax payment.')
              : (language === 'bn' ? 'পেমেন্ট রেকর্ড সংরক্ষিত হয়েছে; নিষ্পত্তি যাচাই হয়নি।' : 'Payment record saved; settlement is not verified.')}</p>
          </div>
        )}
        <div className="payment-lifecycle__actions no-print">
          {bankPending && (
            <>
              <button type="button" className="payment-lifecycle__secondary" onClick={() => window.print()}>
                <FileText size={16} />{language === 'bn' ? 'স্লিপ প্রিন্ট করুন' : 'Print payment slip'}
              </button>
              {!embedded && (
                <button type="button" className="payment-lifecycle__primary" onClick={onSimulateBankSettlement}>
                  {language === 'bn' ? 'ব্যাংক পরিশোধের ধাপে যান' : 'Continue bank payment'}
                </button>
              )}
            </>
          )}
          {declined && !embedded && (
            <button type="button" className="payment-lifecycle__primary" onClick={onRetryPayment} disabled={isProcessing}>
              {retryButtonText}
            </button>
          )}
          {completed && officeMirrorPending && (
            <button type="button" className="payment-lifecycle__secondary" disabled={isProcessing || !canRetryOfficeSync} onClick={onRetryOfficeSync}>
              {language === 'bn' ? 'অফিস সমন্বয় আবার চেষ্টা' : 'Retry Office synchronization'}
            </button>
          )}
          {completed && !embedded && (batchAttempt ? (
            <button type="button" className="payment-lifecycle__primary" onClick={onStartAnotherBatch} disabled={officeMirrorPending}>
              {anotherPaymentLabel}
            </button>
          ) : (
            <button type="button" className="payment-lifecycle__primary" onClick={() => onSetShowReceiptDetails(true)}>
              {language === 'bn' ? 'পেমেন্ট সনদ দেখুন' : 'View payment certificate'} <ArrowRight size={17} />
            </button>
          ))}
        </div>
        {unifiedFlow && embedded && completed && !signedInAccount && createdReceipt && (
          <WalkInChallanAction language={language} onOpen={() => { onSetSelectedWalkInReceipt(createdReceipt); onSetShowReceiptDetails(true); }}>
            {confirmedReceipts.length > 1 && (
              <div className="walkin-result-challan__batch" aria-label={language === 'bn' ? 'এই পেমেন্টের চালানসমূহ' : 'Challans from this payment'}>
                {confirmedReceipts.map((receipt, index) => (
                  <button type="button" key={receipt.id} onClick={() => { onSetSelectedWalkInReceipt(receipt); onSetShowReceiptDetails(true); }}>
                    {language === 'bn' ? 'চালান ' : 'Challan '}{index + 1}: {receipt.challanNo}
                  </button>
                ))}
              </div>
            )}
          </WalkInChallanAction>
        )}
        {unifiedFlow && embedded && completed && !officeMirrorPending && !signedInAccount && !skipPostPaymentLogin && (
          <WalkInResultBenefits language={language} onSignIn={onWalkInSignIn} onSkip={() => onSetSkipPostPaymentLogin(true)} />
        )}
      </PaymentConfirmationLayout>
      {embedded && modalFooterTarget && createPortal(
        <PaymentJourneyFooter
          className="payment-flow-embedded__footer-actions"
          next={
            <>
              {completed && !(unifiedFlow && !signedInAccount) && (batchAttempt ? (
                <button type="button" className="tax-service-choice__continue" onClick={onStartAnotherBatch} disabled={officeMirrorPending}>
                  {anotherPaymentLabel} <ArrowRight size={17} />
                </button>
              ) : (
                <button type="button" className="tax-service-choice__continue" onClick={() => onSetShowReceiptDetails(true)}>
                  {language === 'bn' ? 'পেমেন্ট সনদ' : 'Payment certificate'} <ArrowRight size={17} />
                </button>
              ))}
              {bankPending && (
                <button type="button" className="tax-service-choice__continue" onClick={onSimulateBankSettlement}>
                  {language === 'bn' ? 'ব্যাংক পরিশোধের ধাপে যান' : 'Continue bank payment'} <ArrowRight size={17} />
                </button>
              )}
              {declined && (
                <button type="button" className="tax-service-choice__continue" onClick={onRetryPayment} disabled={isProcessing}>
                  {retryButtonText} <ArrowRight size={17} />
                </button>
              )}
            </>
          }
        />,
        modalFooterTarget,
      )}
    </div>
  );
};

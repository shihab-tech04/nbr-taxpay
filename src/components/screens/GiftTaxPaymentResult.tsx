import {useContext, useState} from 'react';
import {createPortal} from 'react-dom';
import {AlertCircle, ArrowRight, Building2, CheckCircle2, Clock3, FileText} from 'lucide-react';
import {resolveGiftTaxReceipt, giftTaxSampleDocumentKind} from '../../services/giftTaxSampleReceipt';
import {GiftTaxSampleDocument} from './GiftTaxSampleDocument';
import {maskTinForDisplay} from '../../services/tinDisplay';
import type {GiftTaxPaymentInput, GiftTaxPaymentOutcome} from '../../services/giftTaxPaymentGateway';
import {validatedGiftTaxSettlement} from '../../services/giftTaxPaymentGateway';
import {BENEFICIARY_RELATIONS, beneficiaryFinalTagLabel, type BeneficiaryRelation} from '../../services/beneficiaryTags';
import {UiButton} from '../ui/Controls';
import {TaxPayModalFooterTarget} from '../ui/TaxPayModal';
import {PaymentJourneyFooter} from '../ui/PaymentJourneyFooter';
import {
  PaymentConfirmationHeading,
  PaymentConfirmationLayout,
  PaymentConfirmationOverview,
  WalkInResultBenefits,
} from '../ui/UnifiedPaymentStages';

interface Props {
  language: 'en' | 'bn';
  input: GiftTaxPaymentInput;
  outcome: GiftTaxPaymentOutcome;
  onBack: () => void;
  onRetry: () => void;
  onContinueBank: () => void;
  onLogin: () => void;
  onRefresh?: () => void;
  signedIn?: boolean;
  busy?: boolean;
  showSampleDocument?: boolean;
  onShowSampleDocumentChange?: (open: boolean) => void;
}

/**
 * Gift Tax payment result uses the shared PaymentConfirmationLayout,
 * PaymentConfirmationHeading, PaymentConfirmationOverview, WalkInResultBenefits,
 * and shared TaxPayModal footer via PaymentJourneyFooter.
 * Its proof remains strictly sample-only: never claim official settlement,
 * Treasury posting, or donor tax credit for a browser-local or QA simulation.
 */
export function GiftTaxPaymentResult({
  language,
  input,
  outcome,
  onBack,
  onRetry,
  onContinueBank,
  onLogin,
  onRefresh,
  signedIn = false,
  busy = false,
  showSampleDocument: controlledShowSampleDocument,
  onShowSampleDocumentChange,
}: Props) {
  const bn = language === 'bn';
  const t = (en: string, bd: string) => (bn ? bd : en);
  const modalFooterTarget = useContext(TaxPayModalFooterTarget);
  const [internalShowSampleDocument, setInternalShowSampleDocument] = useState(outcome.kind === 'SIMULATED_NO_TAX');
  const [skipAccount, setSkipAccount] = useState(false);

  const showSampleDocument = controlledShowSampleDocument ?? internalShowSampleDocument;
  const setShowSampleDocument = (open: boolean) => {
    setInternalShowSampleDocument(open);
    onShowSampleDocumentChange?.(open);
  };

  const relation =
    input.donee.relationship && BENEFICIARY_RELATIONS.some(value => value === input.donee.relationship)
      ? (input.donee.relationship as BeneficiaryRelation)
      : null;
  const relationship =
    beneficiaryFinalTagLabel(input.donee.tag, relation, language, input.donee.otherLabel) ??
    input.donee.otherLabel ??
    input.donee.relationship ??
    '—';
  const officialProof = validatedGiftTaxSettlement(outcome, input);
  const receipt = resolveGiftTaxReceipt(input, outcome, signedIn);
  const sampleDocumentKind = giftTaxSampleDocumentKind(input, outcome, receipt);
  const missingSignedReceipt = signedIn && outcome.kind === 'SIMULATED_SUCCESS' && !receipt;
  const simulatedSuccess = outcome.kind === 'SIMULATED_SUCCESS' && !!receipt;
  const noTax = outcome.kind === 'SIMULATED_NO_TAX';
  const simulatedPending = outcome.kind === 'SIMULATED_PENDING';
  const failed = outcome.kind === 'FAILED' || outcome.kind === 'SIMULATED_FAILED';
  const syncPending = outcome.kind === 'SIMULATED_SYNC_PENDING';
  const pending = outcome.kind === 'PENDING' || simulatedPending || syncPending || missingSignedReceipt;
  const completed = Boolean(officialProof) || simulatedSuccess || noTax;
  const reference = 'reference' in outcome ? outcome.reference : officialProof?.paymentReference;
  const format = (value: number) =>
    new Intl.NumberFormat(bn ? 'bn-BD' : 'en-IN', {maximumFractionDigits: 2}).format(value);
  const amount = '৳ ' + format(input.estimatedTaxMinor / 100);
  const Icon = pending ? (simulatedPending ? Building2 : Clock3) : failed ? AlertCircle : CheckCircle2;
  const heading = simulatedSuccess
    ? t('Payment record saved', 'পেমেন্ট রেকর্ড সংরক্ষিত')
    : noTax
      ? t('No gift tax payable', 'কোনো দানকর পরিশোধযোগ্য নয়')
      : missingSignedReceipt
        ? t('Payment record not verified', 'পেমেন্ট রেকর্ড যাচাই হয়নি')
        : syncPending
          ? t('Payment synchronization pending', 'পেমেন্ট সিঙ্ক অপেক্ষমাণ')
          : simulatedPending
            ? t('Bank payment slip ready', 'ব্যাংকের জন্য পরিশোধ-স্লিপ প্রস্তুত')
            : pending
              ? t('Payment pending', 'পেমেন্ট অপেক্ষমাণ')
              : failed
                ? t('Payment request declined', 'পরিশোধের অনুরোধ প্রত্যাখ্যাত')
                : officialProof
                  ? t('Payment confirmed', 'পেমেন্ট নিশ্চিত')
                  : t('Payment not started', 'পেমেন্ট শুরু হয়নি');
  const resultText = simulatedSuccess
    ? receipt?.paymentTransactionId
      ? t(
          'Simulated payment recorded in Taxpayer SQL and mirrored to Office. No money, official challan or donor tax credit was created.',
          'করদাতার SQL-এ নমুনা পেমেন্ট সংরক্ষিত এবং অফিসে সিঙ্ক হয়েছে। কোনো টাকা, সরকারি চালান বা দাতার কর ক্রেডিট তৈরি হয়নি।',
        )
      : t(
          'Sample payment record saved in this browser; settlement is not verified. No money, official challan or donor tax credit was created.',
          'এই ব্রাউজারে নমুনা পেমেন্ট রেকর্ড সংরক্ষিত; নিষ্পত্তি যাচাই হয়নি। কোনো টাকা, সরকারি চালান বা দাতার কর ক্রেডিট তৈরি হয়নি।',
        )
    : noTax
      ? t(
          'This review calculates zero Gift Tax. No payment was initiated and no money was charged.',
          'এই হিসাবে দানকর শূন্য। কোনো পেমেন্ট শুরু হয়নি এবং অর্থ কাটা হয়নি।',
        )
      : missingSignedReceipt
        ? t(
            'The saved receipt could not be verified. Close this result and check Activity before making another payment.',
            'সংরক্ষিত রসিদ যাচাই করা যায়নি। ফলাফল বন্ধ করে নতুন পেমেন্টের আগে কার্যক্রম দেখুন।',
          )
        : syncPending
          ? t(
              'The original transaction is not yet fully verified. Retry synchronization with the same reference; do not submit another payment.',
              'মূল লেনদেনের সিঙ্ক যাচাই হয়নি। একই রেফারেন্সে আবার চেষ্টা করুন; নতুন পেমেন্ট করবেন না।',
            )
          : simulatedPending
            ? t(
                'This is not tax paid yet. Only a sample bank payment slip was created; bank settlement and donor credit remain unverified.',
                'এখনও কর পরিশোধ হয়নি। শুধু নমুনা ব্যাংক-স্লিপ তৈরি হয়েছে; ব্যাংক নিষ্পত্তি ও দাতার কর ক্রেডিট যাচাই হয়নি।',
              )
            : failed
              ? t(
                  'The simulated payment was declined. Your Gift Tax details are still available; retry with another sample payment method.',
                  'নমুনা পেমেন্ট প্রত্যাখ্যাত হয়েছে। দানকরের তথ্য সংরক্ষিত আছে; অন্য নমুনা পদ্ধতিতে চেষ্টা করুন।',
                )
              : officialProof
                ? t(
                    'Payment confirmed with independently verified settlement and donor credit.',
                    'স্বতন্ত্রভাবে যাচাইকৃত নিষ্পত্তি ও দাতার কর ক্রেডিটসহ পেমেন্ট নিশ্চিত হয়েছে।',
                  )
                : t(
                    'No Gift Tax settlement has been initiated. No money or official document was created.',
                    'দানকরের কোনো নিষ্পত্তি শুরু হয়নি। অর্থ বা সরকারি নথি তৈরি হয়নি।',
                  );

  if (showSampleDocument && sampleDocumentKind) {
    return (
      <GiftTaxSampleDocument
        language={language}
        input={input}
        kind={sampleDocumentKind}
        relationship={relationship}
        sampleReference={sampleDocumentKind === 'payment-review' ? receipt?.challanNo : undefined}
        onBack={() => setShowSampleDocument(false)}
      />
    );
  }

  const stages = simulatedSuccess
    ? [
        t('Sample payment request started', 'নমুনা পেমেন্ট অনুরোধ শুরু হয়েছে'),
        t('Sample request details prepared', 'নমুনা অনুরোধের তথ্য প্রস্তুত'),
        t('Sample reference generated', 'নমুনা রেফারেন্স তৈরি'),
        t('Sample payment record prepared', 'নমুনা পেমেন্ট রেকর্ড প্রস্তুত'),
        t('Treasury settlement not verified', 'ট্রেজারি নিষ্পত্তি যাচাই হয়নি'),
        t('Donor credit not posted', 'দাতার কর ক্রেডিট পোস্ট হয়নি'),
      ]
    : noTax
      ? [t('Gift Tax reviewed — no payment due', 'দানকর পর্যালোচিত — পরিশোধ প্রযোজ্য নয়')]
      : missingSignedReceipt
        ? [t('Waiting for verified receipt', 'যাচাইকৃত রসিদের অপেক্ষায়')]
        : syncPending
          ? [
              t('Simulation submission prepared', 'নমুনা পেমেন্ট প্রস্তুত'),
              t('Waiting for Taxpayer SQL and Office readback', 'করদাতা SQL এবং অফিস যাচাইয়ের অপেক্ষায়'),
            ]
          : pending
            ? [
                t('Sample bank payment slip prepared', 'নমুনা ব্যাংক পরিশোধ স্লিপ প্রস্তুত'),
                t('Waiting for sample bank confirmation', 'নমুনা ব্যাংক নিশ্চিতকরণের অপেক্ষায়'),
              ]
            : failed
              ? [
                  t('Sample payment request started', 'নমুনা পেমেন্ট অনুরোধ শুরু হয়েছে'),
                  t('Payment request declined', 'পেমেন্টের অনুরোধ প্রত্যাখ্যাত'),
                ]
              : [t('Gift Tax review prepared', 'দানকরের তথ্য পর্যালোচনার জন্য প্রস্তুত')];

  const secondaryAction =
    !syncPending && !missingSignedReceipt ? (
      <UiButton variant="outline" className="payment-lifecycle__secondary" onClick={onBack}>
        {t('Back to final preview', 'চূড়ান্ত পর্যালোচনায় ফিরুন')}
      </UiButton>
    ) : undefined;

  const primaryAction = simulatedPending ? (
    <UiButton className="tax-service-choice__continue" onClick={onContinueBank} disabled={busy}>
      {t('Continue sample bank payment', 'নমুনা ব্যাংক পেমেন্ট এগিয়ে নিন')}
      <ArrowRight size={17} aria-hidden="true" />
    </UiButton>
  ) : failed && 'retryable' in outcome && outcome.retryable ? (
    <UiButton className="tax-service-choice__continue" onClick={onRetry}>
      {t('Try another payment method', 'অন্য পেমেন্ট পদ্ধতিতে চেষ্টা করুন')}
      <ArrowRight size={17} aria-hidden="true" />
    </UiButton>
  ) : (outcome.kind === 'PENDING' || syncPending) && onRefresh ? (
    <UiButton className="tax-service-choice__continue" onClick={onRefresh} disabled={busy}>
      {t('Check status', 'অবস্থা দেখুন')}
    </UiButton>
  ) : sampleDocumentKind ? (
    <UiButton
      className="tax-service-choice__continue"
      data-testid="gift-tax-sample-certificate-action"
      onClick={() => setShowSampleDocument(true)}
    >
      <FileText size={17} aria-hidden="true" />
      {t('View sample certificate', 'নমুনা সনদ দেখুন')}
      <ArrowRight size={17} aria-hidden="true" />
    </UiButton>
  ) : missingSignedReceipt ? (
    <UiButton className="tax-service-choice__continue" onClick={onBack}>
      {t('Close', 'বন্ধ করুন')}
    </UiButton>
  ) : undefined;

  const footerActions = (
    <PaymentJourneyFooter
      className="payment-flow-embedded__footer-actions no-print"
      back={secondaryAction}
      next={primaryAction}
    />
  );

  return (
    <div
      className="payment-flow-embedded payment-flow-embedded--receipt gift-tax-approved-result"
      data-testid="gift-tax-result-shell"
    >
      <PaymentConfirmationLayout
        sectionTestId="gift-tax-payment-result"
        ariaLabel={t('Gift Tax payment result', 'দানকর পেমেন্টের ফলাফল')}
      >
        <PaymentConfirmationHeading
          state={pending ? 'pending' : failed ? 'failed' : completed ? 'complete' : 'running'}
          icon={<Icon size={22} />}
        >
          {heading}
        </PaymentConfirmationHeading>
        <PaymentConfirmationOverview language={language} amount={amount}>
          <div>
            <span>{t('Payment reference', 'পেমেন্ট রেফারেন্স')}</span>
            <strong className="payment-lifecycle__reference-value">{reference ?? '—'}</strong>
          </div>
        </PaymentConfirmationOverview>
        <details
          className="payment-lifecycle__progress-detail"
          open={!completed && !pending && !failed}
          data-testid="gift-tax-result-progress"
        >
          <summary>{t('Payment progress and references', 'পেমেন্টের অগ্রগতি ও রেফারেন্স')}</summary>
          <div className="payment-lifecycle__details">
            <dl className="payment-lifecycle__references">
              <div>
                <dt>{t('Tax event ID', 'কর ইভেন্ট আইডি')}</dt>
                <dd>{t('Not issued — sample only', 'ইস্যু হয়নি — শুধু নমুনা')}</dd>
              </div>
              <div>
                <dt>{t('Payment transaction ID', 'পেমেন্ট ট্রানজেকশন আইডি')}</dt>
                <dd>{receipt?.paymentTransactionId ?? t('Not issued — sample only', 'ইস্যু হয়নি — শুধু নমুনা')}</dd>
              </div>
              <div>
                <dt>{t('Payment reference', 'পেমেন্ট রেফারেন্স')}</dt>
                <dd>{reference ?? '—'}</dd>
              </div>
              <div>
                <dt>{t('Amount', 'মোট অর্থ')}</dt>
                <dd>{amount}</dd>
              </div>
              <div>
                <dt>{t('Donor (tax-liable)', 'দাতা (করদায়ী)')}</dt>
                <dd>
                  {input.donor.name} · {maskTinForDisplay(input.donor.tin)}
                </dd>
              </div>
              <div>
                <dt>{t('Through / Donee', 'মাধ্যম / গ্রহীতা')}</dt>
                <dd>
                  {input.donee.name} · {maskTinForDisplay(input.donee.tin)}
                </dd>
              </div>
            </dl>
            <ol
              className="payment-lifecycle__timeline"
              data-testid="payment-lifecycle"
              aria-label={t('Payment lifecycle', 'পেমেন্টের অবস্থা')}
            >
              {stages.map((stage, index) => (
                <li
                  key={index}
                  className={failed && index === stages.length - 1 ? 'payment-lifecycle__event--failed' : ''}
                >
                  <span className="payment-lifecycle__event-dot" aria-hidden="true">
                    {failed && index === stages.length - 1 ? '!' : pending && index === stages.length - 1 ? '·' : '✓'}
                  </span>
                  <span>{stage}</span>
                </li>
              ))}
            </ol>
          </div>
        </details>
        <div
          className={
            'payment-lifecycle__result payment-lifecycle__result--' +
            (pending ? 'pending' : failed ? 'failed' : 'complete')
          }
        >
          <FileText size={18} aria-hidden="true" />
          <p>{resultText}</p>
        </div>
        {simulatedSuccess && !signedIn && !skipAccount && (
          <WalkInResultBenefits
            language={language}
            onSignIn={onLogin}
            onSkip={() => setSkipAccount(true)}
            footnote={
              receipt?.paymentTransactionId
                ? t(
                    'This simulated payment is saved for your current guest session and is not automatically linked to an account.',
                    'এই নমুনা পেমেন্ট বর্তমান অতিথি সেশনে সংরক্ষিত; কোনো অ্যাকাউন্টের সঙ্গে স্বয়ংক্রিয়ভাবে যুক্ত নয়।',
                  )
                : t(
                    'This is a browser-local Gift Tax simulation and is not automatically linked to an account.',
                    'এটি ব্রাউজারে সংরক্ষিত দানকরের নমুনা; কোনো অ্যাকাউন্টের সঙ্গে স্বয়ংক্রিয়ভাবে যুক্ত নয়।',
                  )
            }
          />
        )}
      </PaymentConfirmationLayout>
      {modalFooterTarget ? createPortal(footerActions, modalFooterTarget) : footerActions}
    </div>
  );
}

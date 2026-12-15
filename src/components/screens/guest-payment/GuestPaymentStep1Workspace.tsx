import React from 'react';
import { ArrowRight } from 'lucide-react';
import { demoIncomeTaxTypeForTin, incomeTaxEntityTypeLabel } from '../../../services/demoIncomeTaxType';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import type { PaymentAccountProfile } from '../../../services/paymentAccountProfile';
import type { Language, PaymentCategory } from '../../../types/tax';
import { PaymentFormSection } from '../../ui/PaymentFormLayout';
import { UiButton } from '../../ui/Controls';
import { PaymentRadioCard } from '../../ui/PaymentRadioCard';
import { TaxpayerTinLookup } from '../../ui/TaxpayerTinLookup';
import { type OtherTaxAllocation, type OtherTaxTaxpayer } from '../OtherTaxBatchComposer';
import { SignedInTaxpayerCard } from '../SignedInPaymentEnhancements';
import { ERROR_ID, type GuestErrorField } from './constants';
import { UnifiedGuestTaxpayerStep } from './UnifiedGuestTaxpayerStep';
import { GuestStep1SignedInBeneficiaries } from './GuestStep1SignedInBeneficiaries';

export interface GuestPaymentStep1WorkspaceProps {
  language: Language;
  embedded: boolean;
  unifiedFlow: boolean;
  unifiedAccountSelection: boolean;
  signedInAccount: boolean;
  ownAccountTax: boolean;
  signedInBeneficiarySelection: boolean;
  simpleOwnOtherTax: boolean;
  otherBatch: boolean;
  isWithholdingMode: boolean;
  initialForSelf?: boolean;
  forSelf: boolean | null;
  category: PaymentCategory;
  taxpayerTin: string;
  otherTaxpayerName: string;
  accountName: string;
  signedInPayerName: string;
  signedInProfile: PaymentAccountProfile | null;
  ownProfile: PaymentAccountProfile | null;
  paymentOwnerId: string | null;
  beneficiaryRefreshKey: number;
  beneficiaryChecking: boolean;
  availableSavedTins: string[] | null;
  savedBeneficiaryPeople: Array<{ tin: string; display_name?: string | null; listName?: string | null }> | null;
  additionalTaxpayers: OtherTaxTaxpayer[];
  batchTaxpayers: OtherTaxTaxpayer[];
  selectedAccountRecipients: OtherTaxTaxpayer[];
  savedBatchTaxpayers: OtherTaxTaxpayer[];
  confirmedOtherTaxTins: Record<string, string>;
  otherTaxLines: OtherTaxAllocation[];
  unifiedOtherTaxParkedLines: OtherTaxAllocation[];
  oneTimeTaxpayer: OtherTaxTaxpayer | null;
  oneTimeTinDraft: string;
  oneTimeSearchMatch: ReturnType<typeof lookupSampleTaxpayer>;
  oneTimeLookupError: string;
  activeOneTimeRecipient: { ownerId: string; tin: string; nameEn: string; nameBn: string } | null;
  primaryOneTimeRecipient: OtherTaxTaxpayer | null;
  sampleTaxpayer: ReturnType<typeof lookupSampleTaxpayer>;
  tinLookupState: 'idle' | 'found' | 'missing';
  allowSyntheticDemoTin: boolean;
  selfLiabilityHasAdditionalRecipients: boolean;
  errorField: GuestErrorField | null;
  errorMessage: string;
  continueHeadLabel: string;
  inlinePaymentCalculation: React.ReactNode;
  taxpayerLookupResult: React.ReactNode;
  payerReceiptFields: React.ReactNode;
  receiptEmailControl: React.ReactNode;
  renderOtherTaxTaxpayerList: (singleSelf: boolean) => React.ReactNode;
  isFieldInvalid: (field: GuestErrorField) => boolean;
  errorDescription: (field: GuestErrorField, hintId?: string) => string | undefined;
  fieldError: (field: GuestErrorField) => React.ReactNode;
  clearValidationError: () => void;
  setValidationError: (message: string, field: GuestErrorField, headId?: number | null) => void;
  clearReferenceSelection: () => void;
  onManageBeneficiaries?: () => void;
  onSetAvailableSavedTins: (tins: string[] | null) => void;
  onSetSavedBeneficiaryPeople: (people: Array<{ tin: string; display_name?: string | null; listName?: string | null }> | null) => void;
  onAddAccountRecipient: (tin: string, name: string) => void;
  onReplaceAccountRecipients: (requested: OtherTaxTaxpayer[]) => void;
  onCanAddAccountRecipient: (tin: string) => boolean;
  onSearchPrimaryTin: () => void;
  onStep1Next: () => void;
  onSelectForSelf: (value: boolean) => void;
  onPrimaryTinInput: (value: string) => void;
  onClearPrimaryTin: () => void;
  onSetOneTimeTaxpayer: React.Dispatch<React.SetStateAction<OtherTaxTaxpayer | null>>;
  onSetOneTimeRecipient: React.Dispatch<React.SetStateAction<{ ownerId: string; tin: string; nameEn: string; nameBn: string } | null>>;
  onSetOneTimeTinDraft: React.Dispatch<React.SetStateAction<string>>;
  onSetOneTimeSearchedTin: React.Dispatch<React.SetStateAction<string | null>>;
  onSetOneTimeLookupError: React.Dispatch<React.SetStateAction<string>>;
  onSetOtherTaxLines: React.Dispatch<React.SetStateAction<OtherTaxAllocation[]>>;
  onSetUnifiedOtherTaxParkedLines: React.Dispatch<React.SetStateAction<OtherTaxAllocation[]>>;
  onSetAdditionalTaxpayers: React.Dispatch<React.SetStateAction<OtherTaxTaxpayer[]>>;
  onSetConfirmedOtherTaxTins: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onSetTin: React.Dispatch<React.SetStateAction<string>>;
  onSetOtherTaxpayerName: React.Dispatch<React.SetStateAction<string>>;
  onSetLastSearchedTin: React.Dispatch<React.SetStateAction<string | null>>;
  onSetIncomeTaxType: React.Dispatch<React.SetStateAction<'NON_COMPANY' | 'COMPANY' | null>>;
  onSetCategory: React.Dispatch<React.SetStateAction<PaymentCategory>>;
  onSetUnifiedReturnSelectionNotice: React.Dispatch<React.SetStateAction<string>>;
  onSetSelectedHeadIds: React.Dispatch<React.SetStateAction<number[]>>;
  onSetAmountInputs: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  onResetAuthorizedTaxpayers: () => void;
}

export const GuestPaymentStep1Workspace: React.FC<GuestPaymentStep1WorkspaceProps> = (props) => {
  const {
    language,
    embedded,
    unifiedFlow,
    unifiedAccountSelection,
    signedInAccount,
    ownAccountTax,
    signedInBeneficiarySelection,
    simpleOwnOtherTax,
    otherBatch,
    isWithholdingMode,
    initialForSelf,
    forSelf,
    taxpayerTin,
    accountName,
    ownProfile,
    batchTaxpayers,
    sampleTaxpayer,
    tinLookupState,
    allowSyntheticDemoTin,
    selfLiabilityHasAdditionalRecipients,
    errorField,
    errorMessage,
    continueHeadLabel,
    inlinePaymentCalculation,
    taxpayerLookupResult,
    payerReceiptFields,
    receiptEmailControl,
    renderOtherTaxTaxpayerList,
    isFieldInvalid,
    errorDescription,
    fieldError,
    onSearchPrimaryTin,
    onStep1Next,
    onSelectForSelf,
    onPrimaryTinInput,
    onClearPrimaryTin,
  } = props;

  if (unifiedAccountSelection) {
    return <UnifiedGuestTaxpayerStep {...props} mode="account" />;
  }

  if (unifiedFlow && !signedInAccount) {
    return <UnifiedGuestTaxpayerStep {...props} mode="guest" />;
  }

  return (
    <div className={`payment-form-layout${embedded ? ' payment-flow-embedded__identity' : ''}`}>
      <div className="payment-form-layout__sections">
        {!embedded || initialForSelf === undefined ? (
          <PaymentFormSection
            number={1}
            staticView={embedded}
            title={language === 'bn' ? 'কার জন্য পরিশোধ করছেন?' : 'Who are you paying for?'}
            description={language === 'bn' ? 'নিজের বা অন্যের হয়ে পরিশোধ নির্বাচন করুন' : 'Choose your relationship to the taxpayer'}
          >
            <fieldset className="payment-form-radio-fieldset" aria-invalid={isFieldInvalid('payerChoice') || undefined}>
              <legend className="sr-only">{language === 'bn' ? 'পরিশোধকারীর ধরন' : 'Payer relationship'}</legend>
              <div className="payment-radio-card-grid">
                {[
                  { value: true, en: isWithholdingMode ? 'I am the withholding agent' : 'My tax liability', bn: isWithholdingMode ? 'আমি উৎসে কর কর্তনকারী' : 'আমার করদায়' },
                  { value: false, en: isWithholdingMode ? 'Paying for the agent' : 'Facilitate another taxpayer’s payment', bn: isWithholdingMode ? 'এজেন্টের পক্ষে পরিশোধ' : 'অন্য করদাতার কর পরিশোধে সহায়তা করুন' },
                ].map(choice => (
                  <PaymentRadioCard
                    key={String(choice.value)}
                    id={choice.value ? 'guest-payer-self' : 'guest-payer-other'}
                    name="guest-payer-relationship"
                    value={String(choice.value)}
                    checked={forSelf === choice.value}
                    onChange={() => onSelectForSelf(choice.value)}
                    title={language === 'bn' ? choice.bn : choice.en}
                    invalid={isFieldInvalid('payerChoice')}
                    errorId={`${ERROR_ID}-payerChoice`}
                  />
                ))}
              </div>
              {forSelf === null && (
                <p className="payment-radio-card__empty">
                  {language === 'bn' ? 'এগিয়ে যেতে একটি বিকল্প নির্বাচন করুন।' : 'No option selected. Choose one to continue.'}
                </p>
              )}
              {fieldError('payerChoice')}
            </fieldset>
          </PaymentFormSection>
        ) : null}

        {forSelf !== null && !(unifiedFlow && otherBatch && !signedInAccount && forSelf === false) && (
          <PaymentFormSection
            number={2}
            staticView={embedded}
            hideHeading={ownAccountTax}
            title={
              simpleOwnOtherTax
                ? language === 'bn'
                  ? 'করদাতার তথ্য'
                  : 'Taxpayer information'
                : signedInAccount && forSelf === false
                  ? language === 'bn'
                    ? 'উপকারভোগী নির্বাচন'
                    : 'Choose beneficiaries'
                  : ownAccountTax
                    ? language === 'bn'
                      ? 'অ্যাকাউন্টের তথ্য'
                      : 'Account details'
                    : otherBatch
                      ? language === 'bn'
                        ? 'পরিশোধকারীর তথ্য'
                        : 'Payer details'
                      : language === 'bn'
                        ? 'করদাতার পরিচয়'
                        : 'Taxpayer identification'
            }
            description={
              simpleOwnOtherTax
                ? ''
                : signedInAccount && forSelf === false
                  ? language === 'bn'
                    ? 'সংরক্ষিত তালিকা থেকে উপকারভোগী নির্বাচন করুন'
                    : 'Select beneficiaries from your saved lists'
                  : ownAccountTax
                    ? language === 'bn'
                      ? 'অ্যাকাউন্ট থেকে আপনার করদাতার তথ্য দেখানো হচ্ছে'
                      : 'Your taxpayer information is filled from your signed-in account'
                    : otherBatch
                      ? ''
                      : language === 'bn'
                        ? 'করদাতার টিআইএন'
                        : 'Taxpayer TIN'
            }
          >
            {signedInBeneficiarySelection && (
              <GuestStep1SignedInBeneficiaries {...props} />
            )}

            {signedInBeneficiarySelection && isFieldInvalid('tin') && (
              <p className="text-sm text-taxpay-error" role="alert">
                {errorMessage}
              </p>
            )}
            {selfLiabilityHasAdditionalRecipients && (
              <p role="alert" data-testid="self-liability-extra-taxpayer-warning" className="mb-3 rounded-lg border border-taxpay-error/30 bg-taxpay-error/10 p-3 text-sm text-taxpay-error">
                {language === 'bn'
                  ? 'এই সংরক্ষিত পেমেন্টে অন্য করদাতার তথ্য আছে। তথ্য না হারিয়ে এগোতে ফিরে গিয়ে অন্য করদাতার কর পরিশোধ নির্বাচন করুন।'
                  : 'This saved payment contains other taxpayers. Go back and choose Facilitate another taxpayer’s payment to keep their allocations.'}
              </p>
            )}
            {simpleOwnOtherTax && renderOtherTaxTaxpayerList(true)}

            <div className="payment-identity__fields">
              {ownAccountTax && <SignedInTaxpayerCard profile={ownProfile} language={language} id="signed-in-account-taxpayer-card" />}
              {!ownAccountTax && !signedInAccount && (!otherBatch || ownAccountTax) && (
                <TaxpayerTinLookup
                  directDigitEdit
                  language={language}
                  className="payment-identity__tin"
                  card
                  tinId="guest-tin"
                  nameId="guest-taxpayer-name"
                  tin={taxpayerTin}
                  hideNameField={tinLookupState !== 'missing'}
                  name={sampleTaxpayer ? (language === 'bn' ? sampleTaxpayer.nameBn : sampleTaxpayer.nameEn) : ownAccountTax ? accountName : ''}
                  tinLabel={isWithholdingMode ? (language === 'bn' ? 'উইথহোল্ডিং এজেন্টের টিআইএন' : 'Withholding agent’s TIN') : undefined}
                  maxTinLength={ownAccountTax || allowSyntheticDemoTin ? 13 : 12}
                  tinPlaceholder={allowSyntheticDemoTin ? (language === 'bn' ? '১২ বা ১৩ সংখ্যার টিআইএন' : '12- or 13-digit TIN') : language === 'bn' ? '১২ সংখ্যার টিআইএন লিখুন' : 'Enter the 12-digit TIN'}
                  readonlyTin={ownAccountTax}
                  canSearch={/^\d{12,13}$/.test(taxpayerTin)}
                  resultShown={tinLookupState === 'found' || tinLookupState === 'missing'}
                  invalidTin={isFieldInvalid('tin')}
                  tinDescribedBy={errorDescription('tin')}
                  onTinChange={onPrimaryTinInput}
                  onClear={onClearPrimaryTin}
                  onSearch={onSearchPrimaryTin}
                  error={fieldError('tin')}
                  status={taxpayerLookupResult}
                />
              )}
              {!unifiedFlow && payerReceiptFields}
            </div>
            {!unifiedFlow && ownAccountTax && !isWithholdingMode && receiptEmailControl}
          </PaymentFormSection>
        )}

        {otherBatch && !ownAccountTax && !signedInAccount && !simpleOwnOtherTax && (
          <PaymentFormSection number={3} staticView={embedded} title={language === 'bn' ? 'করদাতারা' : 'Taxpayers'}>
            {renderOtherTaxTaxpayerList(false)}
          </PaymentFormSection>
        )}

        {unifiedFlow && otherBatch && batchTaxpayers.some(person => person.tin) && (
          <section className="payment-form-section payment-form-section--static" aria-label={language === 'bn' ? 'করদাতার আয়করের ধরন' : 'Taxpayer income tax types'}>
            <div className="payment-form-section__body">
              <h3 className="mb-2 text-sm font-semibold text-taxpay-dark">{language === 'bn' ? 'আয়করের ধরন' : 'Income tax type'}</h3>
              <div className="space-y-3">
                {batchTaxpayers
                  .filter(person => person.tin)
                  .map((person, index) => (
                    <div key={person.id} className="rounded-lg border border-taxpay-border p-3">
                      <div className="block text-sm font-semibold text-taxpay-dark">
                        {person.name || (language === 'bn' ? `করদাতা ${index + 1}` : `Taxpayer ${index + 1}`)}
                        <span className="block text-sm font-normal text-taxpay-muted">
                          {demoIncomeTaxTypeForTin(person.tin) ? incomeTaxEntityTypeLabel(demoIncomeTaxTypeForTin(person.tin)!, language) : language === 'bn' ? 'যাচাই হয়নি' : 'Unverified'}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
              {isFieldInvalid('incomeTaxType') && fieldError('incomeTaxType')}
            </div>
          </section>
        )}

        {!embedded && (
          <div className="flex justify-end pt-3">
            <UiButton
              variant="primary"
              onClick={onStep1Next}
              className="w-full !px-5 text-sm font-bold shadow-sm sm:w-auto"
            >
              <span>{continueHeadLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </UiButton>
          </div>
        )}
      </div>
      {inlinePaymentCalculation}
    </div>
  );
};

import React from 'react';
import { ArrowRight } from 'lucide-react';
import { demoIncomeTaxTypeForTin, incomeTaxEntityTypeLabel, resolveUnifiedIncomeTaxType } from '../../../services/demoIncomeTaxType';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import type { PaymentAccountProfile } from '../../../services/paymentAccountProfile';
import type { Language, PaymentCategory } from '../../../types/tax';
import { PaymentFormSection } from '../../ui/PaymentFormLayout';
import { UiButton } from '../../ui/Controls';
import { PaymentRadioCard } from '../../ui/PaymentRadioCard';
import { TaxpayerTinLookup } from '../../ui/TaxpayerTinLookup';
import { type OtherTaxAllocation, type OtherTaxTaxpayer } from '../OtherTaxBatchComposer';
import { SavedBeneficiaryPicker } from '../SavedBeneficiaryPicker';
import { SignedInTaxpayerCard } from '../SignedInPaymentEnhancements';
import { UnifiedTaxpayerWorkspace } from '../UnifiedTaxpayerWorkspace';
import { ERROR_ID, type GuestErrorField } from './constants';
import { GuestPaymentOneTimeTaxpayer } from './GuestPaymentOneTimeTaxpayer';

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
    category,
    taxpayerTin,
    otherTaxpayerName,
    accountName,
    signedInPayerName,
    signedInProfile,
    ownProfile,
    paymentOwnerId,
    beneficiaryRefreshKey,
    beneficiaryChecking,
    availableSavedTins,
    savedBeneficiaryPeople,
    additionalTaxpayers,
    batchTaxpayers,
    selectedAccountRecipients,
    savedBatchTaxpayers,
    confirmedOtherTaxTins,
    otherTaxLines,
    unifiedOtherTaxParkedLines,
    oneTimeTaxpayer,
    oneTimeTinDraft,
    oneTimeSearchMatch,
    oneTimeLookupError,
    activeOneTimeRecipient,
    primaryOneTimeRecipient,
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
    clearValidationError,
    setValidationError,
    clearReferenceSelection,
    onManageBeneficiaries,
    onSetAvailableSavedTins,
    onSetSavedBeneficiaryPeople,
    onAddAccountRecipient,
    onReplaceAccountRecipients,
    onCanAddAccountRecipient,
    onSearchPrimaryTin,
    onStep1Next,
    onSelectForSelf,
    onPrimaryTinInput,
    onClearPrimaryTin,
    onSetOneTimeTaxpayer,
    onSetOneTimeRecipient,
    onSetOneTimeTinDraft,
    onSetOneTimeSearchedTin,
    onSetOneTimeLookupError,
    onSetOtherTaxLines,
    onSetUnifiedOtherTaxParkedLines,
    onSetAdditionalTaxpayers,
    onSetConfirmedOtherTaxTins,
    onSetTin,
    onSetOtherTaxpayerName,
    onSetLastSearchedTin,
    onSetIncomeTaxType,
    onSetCategory,
    onSetUnifiedReturnSelectionNotice,
    onSetSelectedHeadIds,
    onSetAmountInputs,
    onResetAuthorizedTaxpayers,
  } = props;

  if (unifiedAccountSelection) {
    return (
      <UnifiedTaxpayerWorkspace
        language={language}
        primaryTin={taxpayerTin}
        primaryName={otherTaxpayerName}
        additional={additionalTaxpayers}
        confirmedTins={confirmedOtherTaxTins}
        allocations={otherTaxLines.length ? otherTaxLines : unifiedOtherTaxParkedLines}
        error={errorField === 'tin' || errorField === 'incomeTaxType' ? errorMessage : undefined}
        onAddPrimary={onAddAccountRecipient}
        onAddAdditional={p => onAddAccountRecipient(p.tin, p.name)}
        onRemove={id => onReplaceAccountRecipients(selectedAccountRecipients.filter(p => p.id !== id))}
        account={{
          own: signedInProfile ? { tin: signedInProfile.tin, name: signedInPayerName } : null,
          selected: selectedAccountRecipients,
          onToggleOwn: () => {
            if (!signedInProfile) return;
            onReplaceAccountRecipients(
              selectedAccountRecipients.some(p => p.tin === signedInProfile.tin)
                ? selectedAccountRecipients.filter(p => p.tin !== signedInProfile.tin)
                : [{ id: crypto.randomUUID(), tin: signedInProfile.tin, name: signedInPayerName }, ...selectedAccountRecipients],
            );
          },
          canAdd: onCanAddAccountRecipient,
          onAdd: onAddAccountRecipient,
          classification: (tinValue: string) =>
            demoIncomeTaxTypeForTin(tinValue) ?? (availableSavedTins?.includes(tinValue) ? 'NON_COMPANY' : null),
          savedBeneficiaryPeople: savedBeneficiaryPeople ?? [],
          onManageBeneficiaries,
          savedBeneficiaries: (
            <SavedBeneficiaryPicker
              key={beneficiaryRefreshKey}
              language={language}
              allowMultiple
              hideManageButton
              hideSearchInput
              hideSelectionCount
              selectedTins={selectedAccountRecipients.filter(p => p.tin !== signedInProfile?.tin).map(p => p.tin)}
              onAvailableTins={onSetAvailableSavedTins}
              onAvailablePeople={onSetSavedBeneficiaryPeople}
              onManage={onManageBeneficiaries}
              onChoose={people => {
                if (!signedInProfile || !availableSavedTins) return;
                const preserved = selectedAccountRecipients.filter(p => p.tin === signedInProfile.tin || !availableSavedTins.includes(p.tin));
                const saved = people
                  .filter(p => p.tin !== signedInProfile.tin && availableSavedTins.includes(p.tin))
                  .map(p => ({ ...p, id: selectedAccountRecipients.find(old => old.tin === p.tin)?.id ?? crypto.randomUUID() }));
                const requested = [...preserved, ...saved];
                const removed = selectedAccountRecipients.find(
                  p => !requested.some(n => n.tin === p.tin) && [...otherTaxLines, ...unifiedOtherTaxParkedLines].some(l => l.taxpayerId === p.id),
                );
                if (removed) {
                  setValidationError(
                    language === 'bn' ? 'নির্বাচিত খাতসহ করদাতা সরাতে ডান পাশের তালিকা ব্যবহার করুন।' : 'To remove a taxpayer with assigned payment heads, use the selected taxpayer list.',
                    'tin',
                  );
                  return;
                }
                onReplaceAccountRecipients(requested);
              }}
            />
          ),
        }}
      />
    );
  }

  if (unifiedFlow && !signedInAccount) {
    return (
      <UnifiedTaxpayerWorkspace
        language={language}
        primaryTin={taxpayerTin}
        primaryName={otherTaxpayerName}
        additional={additionalTaxpayers}
        confirmedTins={confirmedOtherTaxTins}
        allocations={otherTaxLines.length ? otherTaxLines : unifiedOtherTaxParkedLines}
        error={errorField === 'tin' ? errorMessage : undefined}
        onAddPrimary={(newTin, newName) => {
          onSetTin(newTin);
          onSetOtherTaxpayerName(newName);
          onSetLastSearchedTin(newTin);
          onSetConfirmedOtherTaxTins(current => ({ ...current, primary: newTin }));
          if (category === 'TAX_WITH_RETURN') {
            onSetIncomeTaxType(resolveUnifiedIncomeTaxType(newTin, demoIncomeTaxTypeForTin));
          }
          clearValidationError();
        }}
        onAddAdditional={person => {
          onSetAdditionalTaxpayers(current => [...current, person]);
          onSetConfirmedOtherTaxTins(current => ({ ...current, [person.id]: person.tin }));
          if (category === 'TAX_WITH_RETURN') {
            onSetCategory('OTHER_TAX_PAYMENT');
            if (unifiedOtherTaxParkedLines.length) {
              onSetOtherTaxLines(unifiedOtherTaxParkedLines);
              onSetUnifiedOtherTaxParkedLines([]);
            }
            onSetUnifiedReturnSelectionNotice(
              language === 'bn'
                ? 'একাধিক করদাতার জন্য অন্যান্য কর নির্বাচন করা হয়েছে। রিটার্নসহ কর কেবল একজনের জন্য।'
                : 'Other tax is selected for multiple taxpayers. Tax with Return is available for one taxpayer only.',
            );
          }
          clearValidationError();
        }}
        onRemove={id => {
          if (id === 'primary') {
            const [promote, ...rest] = additionalTaxpayers;
            onSetTin(promote?.tin ?? '');
            onSetOtherTaxpayerName(promote?.name ?? '');
            onSetLastSearchedTin(promote?.tin ?? null);
            onSetAdditionalTaxpayers(rest);
            onSetConfirmedOtherTaxTins(current => {
              const next = { ...current };
              delete next.primary;
              if (promote) {
                delete next[promote.id];
                next.primary = promote.tin;
              }
              return next;
            });
            onSetOtherTaxLines(current =>
              current.filter(line => line.taxpayerId !== 'primary').map(line => (line.taxpayerId === promote?.id ? { ...line, taxpayerId: 'primary' } : line)),
            );
            onSetUnifiedOtherTaxParkedLines(current =>
              current.filter(line => line.taxpayerId !== 'primary').map(line => (line.taxpayerId === promote?.id ? { ...line, taxpayerId: 'primary' } : line)),
            );
            if (category === 'TAX_WITH_RETURN') {
              onSetIncomeTaxType(resolveUnifiedIncomeTaxType(promote?.tin, demoIncomeTaxTypeForTin));
            }
          } else {
            onSetAdditionalTaxpayers(current => current.filter(person => person.id !== id));
            onSetConfirmedOtherTaxTins(current => {
              const next = { ...current };
              delete next[id];
              return next;
            });
            onSetOtherTaxLines(current => current.filter(line => line.taxpayerId !== id));
            onSetUnifiedOtherTaxParkedLines(current => current.filter(line => line.taxpayerId !== id));
          }
          onSetUnifiedReturnSelectionNotice('');
          clearValidationError();
        }}
      />
    );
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
              <SavedBeneficiaryPicker
                key={beneficiaryRefreshKey}
                language={language}
                allowMultiple={otherBatch}
                selectedTins={(otherBatch ? batchTaxpayers : batchTaxpayers.slice(0, 1)).map(person => person.tin).filter(Boolean)}
                onAvailableTins={onSetAvailableSavedTins}
                allowOneTimeFallback={Boolean(paymentOwnerId)}
                fallbackSelection={activeOneTimeRecipient ? { tin: activeOneTimeRecipient.tin, name: language === 'bn' ? activeOneTimeRecipient.nameBn : activeOneTimeRecipient.nameEn } : null}
                onFallbackClear={() => {
                  if (oneTimeTaxpayer) onSetOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== oneTimeTaxpayer.id));
                  if (primaryOneTimeRecipient) {
                    onSetOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== 'primary'));
                    onSetTin('');
                    onSetOtherTaxpayerName('');
                  }
                  onSetOneTimeTaxpayer(null);
                  onSetOneTimeRecipient(null);
                  onSetOneTimeTinDraft('');
                  onSetOneTimeSearchedTin(null);
                  onSetOneTimeLookupError('');
                }}
                onFallbackSelect={person => {
                  const ownerId = paymentOwnerId;
                  const match = lookupSampleTaxpayer(person.tin);
                  if (
                    !ownerId ||
                    !signedInBeneficiarySelection ||
                    !availableSavedTins ||
                    availableSavedTins.includes(person.tin) ||
                    person.tin === signedInProfile?.tin ||
                    !match ||
                    (match.nameEn !== person.name && match.nameBn !== person.name)
                  ) {
                    return;
                  }
                  const savedPrimary = Boolean(taxpayerTin && availableSavedTins.includes(taxpayerTin));
                  if (oneTimeTaxpayer) onSetOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== oneTimeTaxpayer.id));
                  onSetOneTimeRecipient({ ownerId, tin: match.tin, nameEn: match.nameEn, nameBn: match.nameBn });
                  if (otherBatch && savedPrimary) {
                    onSetOneTimeTaxpayer({ id: crypto.randomUUID(), tin: match.tin, name: match.nameEn });
                  } else {
                    onSetTin(match.tin);
                    onSetOtherTaxpayerName(match.nameEn);
                    onSetOneTimeTaxpayer(null);
                    onSetAdditionalTaxpayers([]);
                    onSetOtherTaxLines([]);
                    onSetSelectedHeadIds([]);
                    onSetAmountInputs({});
                  }
                  onSetOneTimeTinDraft('');
                  onSetOneTimeSearchedTin(null);
                  onSetOneTimeLookupError('');
                }}
                onChoose={selected => {
                  clearReferenceSelection();
                  const unique = selected
                    .filter((person, index) => selected.findIndex(candidate => candidate.tin === person.tin) === index)
                    .filter(person => Boolean(availableSavedTins?.includes(person.tin)));
                  const first = unique[0];
                  const priorPrimaryTin = taxpayerTin;
                  if (primaryOneTimeRecipient && first?.tin !== primaryOneTimeRecipient.tin) onSetOneTimeRecipient(null);
                  if (oneTimeTaxpayer && unique.some(person => person.tin === oneTimeTaxpayer.tin)) {
                    onSetOneTimeLookupError(
                      language === 'bn'
                        ? 'এই টিআইএনটি সংরক্ষিত তালিকায় আছে। পেমেন্টে সংরক্ষিত উপকারভোগী নির্বাচন করুন।'
                        : 'This TIN is already saved. Select its saved beneficiary entry for this payment.',
                    );
                    return;
                  }
                  const additional = otherBatch
                    ? unique.slice(1).map(person => {
                        const previous = additionalTaxpayers.find(candidate => candidate.tin === person.tin);
                        return { ...person, id: previous?.id ?? crypto.randomUUID() };
                      })
                    : [];
                  onSetTin(first?.tin ?? '');
                  onSetOtherTaxpayerName(first?.name ?? '');
                  onSetAdditionalTaxpayers(additional);
                  onSetOtherTaxLines(lines =>
                    lines.filter(line =>
                      line.taxpayerId === 'primary'
                        ? Boolean(first && first.tin === priorPrimaryTin)
                        : additional.some(person => person.id === line.taxpayerId) || Boolean(oneTimeTaxpayer && line.taxpayerId === oneTimeTaxpayer.id),
                    ),
                  );
                  onSetOneTimeLookupError('');
                  onResetAuthorizedTaxpayers();
                  clearValidationError();
                }}
              />
            )}

            {signedInBeneficiarySelection && otherBatch && !primaryOneTimeRecipient && (
              <GuestPaymentOneTimeTaxpayer
                language={language}
                oneTimeTaxpayer={oneTimeTaxpayer}
                oneTimeTinDraft={oneTimeTinDraft}
                oneTimeSearchMatch={oneTimeSearchMatch}
                oneTimeLookupError={oneTimeLookupError}
                availableSavedTins={availableSavedTins}
                savedBatchTaxpayers={savedBatchTaxpayers}
                paymentOwnerId={paymentOwnerId}
                beneficiaryChecking={beneficiaryChecking}
                onRemoveOneTimeTaxpayer={taxpayerId => {
                  onSetOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== taxpayerId));
                  onSetOneTimeTaxpayer(null);
                  onSetOneTimeRecipient(null);
                  onSetOneTimeTinDraft('');
                  onSetOneTimeSearchedTin(null);
                  onSetOneTimeLookupError('');
                }}
                onTinDraftChange={value => {
                  onSetOneTimeTinDraft(value);
                  onSetOneTimeSearchedTin(null);
                  onSetOneTimeLookupError('');
                }}
                onSearch={() => {
                  onSetOneTimeSearchedTin(oneTimeTinDraft);
                  const match = lookupSampleTaxpayer(oneTimeTinDraft);
                  if (!match || match.tin !== oneTimeTinDraft) {
                    onSetOneTimeLookupError(language === 'bn' ? 'টিআইএন তথ্য পাওয়া যায়নি।' : 'TIN information not found.');
                  } else if (availableSavedTins?.includes(oneTimeTinDraft) || savedBatchTaxpayers.some(person => person.tin === oneTimeTinDraft)) {
                    onSetOneTimeLookupError(
                      language === 'bn'
                        ? 'এই টিআইএনটি ইতিমধ্যে নির্বাচিত বা সংরক্ষিত। পেমেন্টের জন্য সংরক্ষিত উপকারভোগী নির্বাচন করুন।'
                        : 'This TIN is already selected or saved. Select the saved beneficiary entry for this payment.',
                    );
                  } else {
                    onSetOneTimeLookupError('');
                  }
                }}
                onClear={() => {
                  onSetOneTimeTinDraft('');
                  onSetOneTimeSearchedTin(null);
                  onSetOneTimeLookupError('');
                }}
                onAddMatchedTaxpayer={match => {
                  if (!availableSavedTins || availableSavedTins.includes(oneTimeTinDraft) || savedBatchTaxpayers.some(person => person.tin === oneTimeTinDraft)) {
                    onSetOneTimeLookupError(
                      language === 'bn'
                        ? 'এই টিআইএনটি ইতিমধ্যে নির্বাচিত বা সংরক্ষিত। পেমেন্টের জন্য সংরক্ষিত উপকারভোগী নির্বাচন করুন।'
                        : 'This TIN is already selected or saved. Select the saved beneficiary entry for this payment.',
                    );
                    return;
                  }
                  onSetOneTimeTaxpayer({ id: crypto.randomUUID(), tin: match.tin, name: match.nameEn });
                  if (paymentOwnerId) onSetOneTimeRecipient({ ownerId: paymentOwnerId, tin: match.tin, nameEn: match.nameEn, nameBn: match.nameBn });
                  onSetOneTimeTinDraft('');
                  onSetOneTimeSearchedTin(null);
                  onSetOneTimeLookupError('');
                }}
              />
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

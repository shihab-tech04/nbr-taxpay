import React from 'react';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import type { PaymentAccountProfile } from '../../../services/paymentAccountProfile';
import type { Language } from '../../../types/tax';
import { type OtherTaxAllocation, type OtherTaxTaxpayer } from '../OtherTaxBatchComposer';
import { SavedBeneficiaryPicker } from '../SavedBeneficiaryPicker';
import { GuestPaymentOneTimeTaxpayer } from './GuestPaymentOneTimeTaxpayer';

export interface GuestStep1SignedInBeneficiariesProps {
  language: Language;
  otherBatch: boolean;
  beneficiaryRefreshKey: number;
  beneficiaryChecking: boolean;
  batchTaxpayers: OtherTaxTaxpayer[];
  additionalTaxpayers: OtherTaxTaxpayer[];
  savedBatchTaxpayers: OtherTaxTaxpayer[];
  availableSavedTins: string[] | null;
  signedInProfile: PaymentAccountProfile | null;
  paymentOwnerId: string | null;
  taxpayerTin: string;
  oneTimeTaxpayer: OtherTaxTaxpayer | null;
  oneTimeTinDraft: string;
  oneTimeSearchMatch: ReturnType<typeof lookupSampleTaxpayer>;
  oneTimeLookupError: string;
  activeOneTimeRecipient: { ownerId: string; tin: string; nameEn: string; nameBn: string } | null;
  primaryOneTimeRecipient: OtherTaxTaxpayer | null;
  clearReferenceSelection: () => void;
  clearValidationError: () => void;
  onResetAuthorizedTaxpayers: () => void;
  onSetAvailableSavedTins: (tins: string[] | null) => void;
  onSetOneTimeTaxpayer: React.Dispatch<React.SetStateAction<OtherTaxTaxpayer | null>>;
  onSetOneTimeRecipient: React.Dispatch<React.SetStateAction<{ ownerId: string; tin: string; nameEn: string; nameBn: string } | null>>;
  onSetOneTimeTinDraft: React.Dispatch<React.SetStateAction<string>>;
  onSetOneTimeSearchedTin: React.Dispatch<React.SetStateAction<string | null>>;
  onSetOneTimeLookupError: React.Dispatch<React.SetStateAction<string>>;
  onSetOtherTaxLines: React.Dispatch<React.SetStateAction<OtherTaxAllocation[]>>;
  onSetAdditionalTaxpayers: React.Dispatch<React.SetStateAction<OtherTaxTaxpayer[]>>;
  onSetTin: React.Dispatch<React.SetStateAction<string>>;
  onSetOtherTaxpayerName: React.Dispatch<React.SetStateAction<string>>;
  onSetSelectedHeadIds: React.Dispatch<React.SetStateAction<number[]>>;
  onSetAmountInputs: React.Dispatch<React.SetStateAction<Record<number, string>>>;
}

export const GuestStep1SignedInBeneficiaries: React.FC<GuestStep1SignedInBeneficiariesProps> = ({
  language,
  otherBatch,
  beneficiaryRefreshKey,
  beneficiaryChecking,
  batchTaxpayers,
  additionalTaxpayers,
  savedBatchTaxpayers,
  availableSavedTins,
  signedInProfile,
  paymentOwnerId,
  taxpayerTin,
  oneTimeTaxpayer,
  oneTimeTinDraft,
  oneTimeSearchMatch,
  oneTimeLookupError,
  activeOneTimeRecipient,
  primaryOneTimeRecipient,
  clearReferenceSelection,
  clearValidationError,
  onResetAuthorizedTaxpayers,
  onSetAvailableSavedTins,
  onSetOneTimeTaxpayer,
  onSetOneTimeRecipient,
  onSetOneTimeTinDraft,
  onSetOneTimeSearchedTin,
  onSetOneTimeLookupError,
  onSetOtherTaxLines,
  onSetAdditionalTaxpayers,
  onSetTin,
  onSetOtherTaxpayerName,
  onSetSelectedHeadIds,
  onSetAmountInputs,
}) => (
  <>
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

    {otherBatch && !primaryOneTimeRecipient && (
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
  </>
);

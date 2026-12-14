import React from 'react';
import { demoIncomeTaxTypeForTin, taxpayerCardClassificationLabel } from '../../../services/demoIncomeTaxType';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import { TaxpayerTinLookup, TaxpayerTinSearchResultCard } from '../../ui/TaxpayerTinLookup';
import { UiButton } from '../../ui/Controls';
import type { OtherTaxTaxpayer } from '../OtherTaxBatchComposer';

interface GuestPaymentOneTimeTaxpayerProps {
  language: 'en' | 'bn';
  oneTimeTaxpayer: OtherTaxTaxpayer | null;
  oneTimeTinDraft: string;
  oneTimeSearchMatch: ReturnType<typeof lookupSampleTaxpayer>;
  oneTimeLookupError: string;
  availableSavedTins: string[] | null;
  savedBatchTaxpayers: OtherTaxTaxpayer[];
  paymentOwnerId: string | null;
  beneficiaryChecking: boolean;
  onRemoveOneTimeTaxpayer: (taxpayerId: string) => void;
  onTinDraftChange: (value: string) => void;
  onSearch: () => void;
  onClear: () => void;
  onAddMatchedTaxpayer: (match: NonNullable<ReturnType<typeof lookupSampleTaxpayer>>) => void;
}

export const GuestPaymentOneTimeTaxpayer: React.FC<GuestPaymentOneTimeTaxpayerProps> = ({
  language,
  oneTimeTaxpayer,
  oneTimeTinDraft,
  oneTimeSearchMatch,
  oneTimeLookupError,
  availableSavedTins,
  savedBatchTaxpayers,
  paymentOwnerId,
  beneficiaryChecking,
  onRemoveOneTimeTaxpayer,
  onTinDraftChange,
  onSearch,
  onClear,
  onAddMatchedTaxpayer,
}) => {
  return (
    <section
      className="col-span-full space-y-3 rounded-lg border border-taxpay-border p-3"
      data-testid="one-time-taxpayer-entry"
      aria-label={language === 'bn' ? 'একবারের করদাতা' : 'One-time taxpayer'}
    >
      <div>
        <h3 className="text-sm font-semibold text-taxpay-dark">
          {language === 'bn' ? 'এই পেমেন্টের জন্য নতুন করদাতা যোগ করুন' : 'Add a one-time taxpayer for this payment'}
        </h3>
        <p className="mt-1 text-sm text-taxpay-muted">
          {language === 'bn'
            ? 'এই করদাতা শুধু এই পেমেন্টে ব্যবহার হবে এবং সংরক্ষিত উপকারভোগীর তালিকায় যোগ হবে না।'
            : 'This taxpayer is used only for this payment and is not added to your saved beneficiary lists.'}
        </p>
      </div>
      {oneTimeTaxpayer ? (
        <div className="space-y-3" data-testid="confirmed-one-time-taxpayer">
          <TaxpayerTinSearchResultCard
            key={oneTimeTaxpayer.tin}
            language={language}
            tin={oneTimeTaxpayer.tin}
            name={oneTimeTaxpayer.name}
            classification={taxpayerCardClassificationLabel(demoIncomeTaxTypeForTin(oneTimeTaxpayer.tin), language)}
          />
          <UiButton
            variant="outline"
            className="!min-h-10 !px-3 text-sm text-taxpay-dark"
            onClick={() => onRemoveOneTimeTaxpayer(oneTimeTaxpayer.id)}
          >
            {language === 'bn' ? 'পেমেন্ট থেকে সরান' : 'Remove from this payment'}
          </UiButton>
        </div>
      ) : (
        <>
          <TaxpayerTinLookup
            directDigitEdit
            language={language}
            tinId="other-tax-one-time-tin"
            nameId="other-tax-one-time-name"
            tin={oneTimeTinDraft}
            name={oneTimeSearchMatch ? (language === 'bn' ? oneTimeSearchMatch.nameBn : oneTimeSearchMatch.nameEn) : ''}
            onTinChange={onTinDraftChange}
            onSearch={onSearch}
            onClear={onClear}
            canSearch={/^\d{12}$/.test(oneTimeTinDraft)}
            resultShown={Boolean((oneTimeSearchMatch && oneTimeSearchMatch.tin === oneTimeTinDraft) || oneTimeLookupError)}
            maxTinLength={12}
            heading={language === 'bn' ? 'করদাতার টিআইএন অনুসন্ধান' : 'Search taxpayer TIN'}
            searchLabel={language === 'bn' ? 'করদাতার টিআইএন খুঁজুন' : 'Search one-time taxpayer'}
            hideNameField
            className="w-full"
          />
          {oneTimeLookupError && <p role="alert" className="text-sm text-taxpay-error">{oneTimeLookupError}</p>}
          {oneTimeSearchMatch && (
            <TaxpayerTinSearchResultCard
              key={oneTimeTinDraft}
              testId="one-time-taxpayer-preview"
              language={language}
              tin={oneTimeTinDraft}
              name={language === 'bn' ? oneTimeSearchMatch.nameBn : oneTimeSearchMatch.nameEn}
              classification={taxpayerCardClassificationLabel(demoIncomeTaxTypeForTin(oneTimeTinDraft), language)}
              canAdd={Boolean(
                availableSavedTins &&
                paymentOwnerId &&
                !oneTimeLookupError &&
                oneTimeSearchMatch.tin === oneTimeTinDraft &&
                !beneficiaryChecking &&
                !availableSavedTins.includes(oneTimeTinDraft) &&
                !savedBatchTaxpayers.some(person => person.tin === oneTimeTinDraft),
              )}
              addLabel={language === 'bn' ? 'এই পেমেন্টে যোগ করুন' : 'Add to this payment'}
              onAdd={() => onAddMatchedTaxpayer(oneTimeSearchMatch)}
            />
          )}
        </>
      )}
    </section>
  );
};

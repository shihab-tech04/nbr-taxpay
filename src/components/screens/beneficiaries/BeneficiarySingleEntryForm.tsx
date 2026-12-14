import React from 'react';
import { SAMPLE_TIN_SUGGESTIONS } from '../../../data/sampleTinSuggestions';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import type { Language } from '../../../types/tax';
import { TaxpayerTinLookup, TaxpayerTinSearchResultCard } from '../../ui/TaxpayerTinLookup';

export interface BeneficiarySingleEntryFormProps {
  language: Language;
  tin: string;
  name: string;
  searchedBeneficiaryTin: string | null;
  existingTins: Set<string>;
  reviewedBeneficiary: boolean;
  reviewedBeneficiaryMatch: ReturnType<typeof lookupSampleTaxpayer>;
  classificationLabel?: string;
  onNameChange: (value: string) => void;
  onTinChange: (value: string) => void;
  onClear: () => void;
  onSearch: () => void;
  onSubmit: (event: React.FormEvent) => void;
}

export const BeneficiarySingleEntryForm: React.FC<BeneficiarySingleEntryFormProps> = ({
  language,
  tin,
  name,
  searchedBeneficiaryTin,
  existingTins,
  reviewedBeneficiary,
  reviewedBeneficiaryMatch,
  classificationLabel,
  onNameChange,
  onTinChange,
  onClear,
  onSearch,
  onSubmit,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);
  const exactMatch = searchedBeneficiaryTin === tin ? lookupSampleTaxpayer(tin) : null;

  return (
    <form id="beneficiary-single-form" className="space-y-3" onSubmit={onSubmit}>
      <TaxpayerTinLookup
        language={language}
        card
        heading={tr('Taxpayer information', 'করদাতার তথ্য')}
        tinId="beneficiary-tin"
        nameId="beneficiary-name"
        tin={tin}
        name={exactMatch ? (bn ? exactMatch.nameBn : exactMatch.nameEn) : name}
        canSearch={/^\d{12}$/.test(tin)}
        resultShown={Boolean(searchedBeneficiaryTin && searchedBeneficiaryTin === tin)}
        suggestedTins={SAMPLE_TIN_SUGGESTIONS.filter((candidate) => !existingTins.has(candidate))}
        hideNameField={Boolean(reviewedBeneficiaryMatch)}
        editableName={!exactMatch}
        onNameChange={onNameChange}
        tinPlaceholder={tr('12-digit TIN', '১২ সংখ্যার টিআইএন')}
        onTinChange={onTinChange}
        onClear={onClear}
        onSearch={onSearch}
        status={
          searchedBeneficiaryTin === tin && tin.length === 12 && !lookupSampleTaxpayer(tin) ? (
            <p className="text-sm text-taxpay-muted" role="status">
              {tr('No sample name found. You may enter a name or leave it empty.', 'নমুনা তথ্য থেকে নাম পাওয়া যায়নি। নাম লিখতে পারেন অথবা ফাঁকা রাখতে পারেন।')}
            </p>
          ) : undefined
        }
      />
      {reviewedBeneficiary && (
        <TaxpayerTinSearchResultCard
          key={tin}
          language={language}
          tin={tin}
          name={reviewedBeneficiaryMatch ? (bn ? reviewedBeneficiaryMatch.nameBn : reviewedBeneficiaryMatch.nameEn) : name.trim() || tr('Not provided', 'দেওয়া হয়নি')}
          classification={classificationLabel}
          testId="searched-taxpayer-card"
          summaryTestId="searched-taxpayer-summary"
        />
      )}
    </form>
  );
};

import React from 'react';
import { UiButton } from './Controls';
import { TaxpayerTinLookup, TaxpayerTinSearchResultCard } from './TaxpayerTinLookup';

export interface AddOtherTaxpayersSearchMatch {
  tin: string;
  nameEn: string;
  nameBn: string;
  source?: 'self' | 'beneficiary' | 'database';
  listName?: string | null;
}

export interface AddOtherTaxpayersSectionProps {
  language: 'en' | 'bn';
  heading: string;
  tin: string;
  searchedTin: string | null;
  searched: AddOtherTaxpayersSearchMatch | null;
  classificationLabel?: string;
  duplicateMessage?: string;
  classificationError?: string;
  canAdd: boolean;
  onTinChange: (tin: string) => void;
  onSearch: () => void;
  onClear: () => void;
  onAdd: () => void;
  searchLabel?: string;
  tinId?: string;
  nameId?: string;
  inputTestId?: string;
  segmentsTestId?: string;
  resultTestId?: string;
  savedBeneficiaries?: React.ReactNode;
  savedBeneficiariesHeading?: string;
  onManageBeneficiaries?: () => void;
  manageBeneficiariesLabel?: string;
  error?: string;
}

/**
 * Reusable taxpayer lookup + saved-beneficiary selection block.
 * Enforces a single TIN search control across beneficiaries and sample taxpayer profiles.
 */
export function AddOtherTaxpayersSection({
  language,
  heading,
  tin,
  searchedTin,
  searched,
  classificationLabel,
  duplicateMessage,
  classificationError,
  canAdd,
  onTinChange,
  onSearch,
  onClear,
  onAdd,
  searchLabel,
  tinId = 'guest-tin',
  nameId = 'unified-taxpayer-name',
  inputTestId = 'unified-tin-input',
  segmentsTestId = 'unified-v5-tin-blocks',
  resultTestId = 'unified-taxpayer-search-result',
  savedBeneficiaries,
  savedBeneficiariesHeading,
  onManageBeneficiaries,
  manageBeneficiariesLabel,
  error,
}: AddOtherTaxpayersSectionProps) {
  const bn = language === 'bn';
  const tx = (en: string, bangla: string) => (bn ? bangla : en);
  const resultShown = Boolean(searchedTin && searchedTin === tin);

  return (
    <div className="add-other-taxpayers-section">
      <h3 className="unified-taxpayer-workspace__heading">{heading}</h3>
      <TaxpayerTinLookup
        language={language}
        tinId={tinId}
        nameId={nameId}
        tin={tin}
        name={searched ? (bn ? searched.nameBn : searched.nameEn) : ''}
        onTinChange={onTinChange}
        onClear={onClear}
        onSearch={onSearch}
        canSearch={/^\d{12}$/.test(tin)}
        resultShown={resultShown}
        maxTinLength={12}
        suggestedTins={[]}
        omitNameField
        submitOnEnter
        showClearButton={false}
        directDigitEdit
        searchLabel={searchLabel ?? tx('Search taxpayer TIN', 'করদাতার টিআইএন অনুসন্ধান')}
        inputTestId={inputTestId}
        segmentsTestId={segmentsTestId}
        className="unified-taxpayer-workspace__shared-lookup"
      />
      {resultShown && (
        <div className="unified-taxpayer-workspace__result" aria-live="polite">
          {!searched && (
            <p role="alert" className="unified-taxpayer-workspace__error">
              {tx('TIN information not found.', 'টিআইএন তথ্য পাওয়া যায়নি।')}
            </p>
          )}
          {searched && (
            <TaxpayerTinSearchResultCard
              key={searched.tin}
              language={language}
              tin={searched.tin}
              name={bn ? searched.nameBn : searched.nameEn}
              classification={classificationLabel}
              duplicateMessage={duplicateMessage}
              classificationError={classificationError}
              onAdd={onAdd}
              canAdd={canAdd}
              testId={resultTestId}
            />
          )}
        </div>
      )}
      {savedBeneficiaries && (
        <section className="unified-account-beneficiaries">
          <div className="add-other-taxpayers-section__saved-header">
            <h3 className="unified-taxpayer-workspace__heading">
              {savedBeneficiariesHeading ?? tx('Saved beneficiaries', 'সংরক্ষিত উপকারভোগী')}
            </h3>
            {onManageBeneficiaries && (
              <UiButton
                type="button"
                variant="outline"
                className="add-other-taxpayers-section__manage-btn !min-h-9 !px-3 !py-1.5 shrink-0 text-sm font-semibold"
                onClick={onManageBeneficiaries}
              >
                {manageBeneficiariesLabel ?? tx('Manage beneficiaries', 'উপকারভোগী পরিচালনা')}
              </UiButton>
            )}
          </div>
          {savedBeneficiaries}
        </section>
      )}
      {error && (
        <p role="alert" className="unified-taxpayer-workspace__error">
          {error}
        </p>
      )}
    </div>
  );
}

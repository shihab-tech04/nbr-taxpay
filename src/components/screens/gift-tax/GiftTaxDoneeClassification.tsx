import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { Language } from '../../../types/tax';
import type { CandidateDeclarationDerived } from '../../../services/giftTaxStep1State';
import { UiButton, UiInput } from '../../ui/Controls';
import { SearchableSelect } from '../../ui/SearchableSelect';
import { GiftTaxRoleExemptionControls, type GiftTaxDeclaredRole } from '../GiftTaxRoleExemptionControls';
import { GIFT_INPUT_CLASS } from './helpers';

export interface DoneeRelationshipOption {
  value: string;
  label: string;
  group: string;
}

export interface GiftTaxDoneeClassificationProps {
  language: Language;
  editingDonee: boolean;
  doneeChoice: string;
  doneeOther: string;
  doneeClassValid: boolean;
  doneeOptions: DoneeRelationshipOption[];
  declaredRole: GiftTaxDeclaredRole;
  candidateClaimRequested: boolean;
  candidateDeclaration: CandidateDeclarationDerived;
  onChoiceChange: (value: string) => void;
  onOtherChange: (value: string) => void;
  onRoleChange: (role: GiftTaxDeclaredRole) => void;
  onClaimChange: (requested: boolean) => void;
  onToggleConfirm: () => void;
  onCommitDonee: () => void;
}

export const GiftTaxDoneeClassification: React.FC<GiftTaxDoneeClassificationProps> = ({
  language,
  editingDonee,
  doneeChoice,
  doneeOther,
  doneeClassValid,
  doneeOptions,
  declaredRole,
  candidateClaimRequested,
  candidateDeclaration,
  onChoiceChange,
  onOtherChange,
  onRoleChange,
  onClaimChange,
  onToggleConfirm,
  onCommitDonee,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);

  return (
    <div className="gift-tax-donee-completion" data-testid="gift-donee-classification">
      <label htmlFor="gift-donee-relationship" className="gift-tax-field-label">
        {t('Donee’s relationship to the donor', 'দাতার সঙ্গে গ্রহীতার সম্পর্ক')} *
      </label>
      <SearchableSelect
        id="gift-donee-relationship"
        language={language}
        required
        viewportPortal
        ariaLabel={t('Donee tag / relationship', 'গ্রহীতার ট্যাগ / সম্পর্ক')}
        value={doneeChoice}
        onChange={onChoiceChange}
        options={doneeOptions}
        placeholder={t('Select a tag or relationship', 'ট্যাগ বা সম্পর্ক নির্বাচন করুন')}
        searchPlaceholder={t('Search relationships', 'সম্পর্ক খুঁজুন')}
        className="gift-tax-relationship-trigger"
      />
      {doneeChoice === 'others' && (
        <div>
          <label htmlFor="gift-donee-other" className="gift-tax-field-label">
            {t('Specify relationship', 'সম্পর্ক লিখুন')} *
          </label>
          <UiInput
            id="gift-donee-other"
            className={GIFT_INPUT_CLASS}
            maxLength={80}
            value={doneeOther}
            required
            aria-invalid={doneeOther.trim().length === 0}
            onChange={(event) => onOtherChange(event.target.value)}
          />
        </div>
      )}
      {doneeClassValid && (
        <GiftTaxRoleExemptionControls
          mode="exemption"
          language={language}
          role={declaredRole}
          onRoleChange={onRoleChange}
          claimRequested={candidateClaimRequested}
          onClaimChange={onClaimChange}
          eligibility={candidateDeclaration.eligibility}
          confirmed={candidateDeclaration.candidateConfirmed}
          canConfirm={candidateDeclaration.canConfirm}
          onConfirm={onToggleConfirm}
        />
      )}
      <div className="gift-tax-donee-completion__footer">
        <p className="gift-tax-donee-completion__helper" role="status" data-testid="gift-donee-next-step">
          {doneeClassValid
            ? editingDonee
              ? t('Relationship selected. Save changes to continue.', 'সম্পর্ক নির্বাচন হয়েছে। এগোতে পরিবর্তন সংরক্ষণ করুন।')
              : t('Relationship selected. Add this person to your payment.', 'সম্পর্ক নির্বাচন হয়েছে। এই ব্যক্তিকে পেমেন্টে যোগ করুন।')
            : doneeChoice === 'others'
              ? t('Enter the relationship above to continue.', 'এগোতে উপরে সম্পর্ক লিখুন।')
              : t('Select a relationship above to enable Add donee.', 'গ্রহীতা যোগ করতে উপরে সম্পর্ক নির্বাচন করুন।')}
        </p>
        <UiButton
          className="gift-tax-action gift-tax-action--primary gift-tax-add-donee"
          disabled={!doneeClassValid}
          onClick={onCommitDonee}
        >
          {editingDonee ? t('Save changes', 'পরিবর্তন সংরক্ষণ করুন') : t('Add donee', 'গ্রহীতা যোগ করুন')}
          <ArrowRight size={16} aria-hidden="true" />
        </UiButton>
      </div>
    </div>
  );
};

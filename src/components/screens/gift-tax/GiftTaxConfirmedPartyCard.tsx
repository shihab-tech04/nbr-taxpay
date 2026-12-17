import React from 'react';
import {Pencil, Trash2} from 'lucide-react';
import {UiIconButton} from '../../ui/Controls';
import {TaxpayerIdentityCard} from '../../ui/TaxpayerIdentityCard';
import {maskTinForDisplay} from '../../../services/tinDisplay';
import {beneficiaryFinalTagLabel, type BeneficiaryRelation, type BeneficiaryTag} from '../../../services/beneficiaryTags';
import {selectedNameMask, type Party, type Person} from './helpers';
import type {Language} from '../../../types/tax';

interface GiftTaxConfirmedPartyCardProps {
  language: Language;
  party: Party;
  confirmed: Person;
  title: string;
  committedDoneeChoice: string;
  committedDoneeClass: {tag: BeneficiaryTag | ''; relationship: BeneficiaryRelation | ''};
  committedDoneeOther: string;
  doneeClassLabel: string;
  eligibilityLabel: string;
  claimStatusLabel: string;
  onBeginEdit: (party: Party) => void;
  onRemoveParty: (party: Party) => void;
}

export const GiftTaxConfirmedPartyCard: React.FC<GiftTaxConfirmedPartyCardProps> = ({
  language,
  party,
  confirmed,
  title,
  committedDoneeChoice,
  committedDoneeClass,
  committedDoneeOther,
  doneeClassLabel,
  eligibilityLabel,
  claimStatusLabel,
  onBeginEdit,
  onRemoveParty,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);
  const editLabel = party === 'donor' ? t('Edit donor', 'দাতা সম্পাদনা করুন') : t('Edit donee', 'গ্রহীতা সম্পাদনা করুন');
  const removeLabel = t('Remove ', 'সরান: ') + title;
  return (
    <TaxpayerIdentityCard
      className="gift-tax-confirmed-person"
      contentClassName="gift-tax-confirmed-person__content"
      identityClassName="gift-tax-confirmed-person__identity"
      nameClassName="gift-tax-confirmed-person__name"
      identifierClassName="gift-tax-confirmed-person__identifier"
      actionsClassName="gift-tax-confirmed-person__actions"
      testId={'gift-confirmed-' + party}
      nameTestId={'gift-confirmed-name-' + party}
      name={selectedNameMask(confirmed.name)}
      identifier={maskTinForDisplay(confirmed.tin)}
      meta={
        party === 'donee' && committedDoneeChoice ? (
          <div className="gift-tax-confirmed-person__meta">
            <span className="gift-tax-confirmed-person__relationship" data-testid="gift-committed-relationship">
              {beneficiaryFinalTagLabel(
                committedDoneeClass.tag || null,
                committedDoneeClass.relationship || null,
                language,
                committedDoneeOther,
              ) ?? doneeClassLabel}
            </span>
            <div className="gift-tax-confirmed-person__exemption" data-testid="gift-committed-exemption">
              <span>{eligibilityLabel}</span>
              <span>
                {t('Exemption claim: ', 'অব্যাহতির দাবি: ')}
                <strong>{claimStatusLabel}</strong>
              </span>
            </div>
          </div>
        ) : undefined
      }
      actions={
        <>
          <UiIconButton
            variant="secondary"
            data-testid={'gift-edit-' + party}
            aria-label={editLabel}
            title={editLabel}
            onClick={() => onBeginEdit(party)}
          >
            <Pencil size={18} aria-hidden="true" />
          </UiIconButton>
          <UiIconButton
            variant="danger"
            className="gift-tax-confirmed-person__remove"
            data-testid={'gift-remove-' + party}
            aria-label={removeLabel}
            title={t('Remove from this payment', 'এই পেমেন্ট থেকে সরান')}
            onClick={() => onRemoveParty(party)}
          >
            <Trash2 size={18} aria-hidden="true" />
          </UiIconButton>
        </>
      }
    />
  );
};

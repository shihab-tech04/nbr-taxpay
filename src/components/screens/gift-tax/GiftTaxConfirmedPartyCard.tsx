import React from 'react';
import {Trash2} from 'lucide-react';
import {TaxpayerIdentityCard} from '../../ui/TaxpayerIdentityCard';
import {maskTinForDisplay} from '../../../services/tinDisplay';
import {beneficiaryFinalTagLabel, type BeneficiaryRelation, type BeneficiaryTag} from '../../../services/beneficiaryTags';
import {GIFT_SECONDARY_CLASS as secondaryClass, selectedNameMask, type Party, type Person} from './helpers';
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
  claimRequested: boolean;
  onBeginEdit: (party: Party) => void;
  onWithdrawClaim: () => void;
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
  claimRequested,
  onBeginEdit,
  onWithdrawClaim,
  onRemoveParty,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);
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
          <button type="button" className={secondaryClass} onClick={() => onBeginEdit(party)}>
            {t('Change', 'পরিবর্তন করুন')}
          </button>
          {party === 'donee' && claimRequested && (
            <button type="button" className={secondaryClass} data-testid="gift-withdraw-exemption" onClick={onWithdrawClaim}>
              {t('Withdraw claim', 'দাবি প্রত্যাহার')}
            </button>
          )}
          <button
            type="button"
            className={secondaryClass + ' gift-tax-confirmed-person__remove'}
            aria-label={t('Remove ', 'সরান: ') + title}
            title={t('Remove from this payment', 'এই পেমেন্ট থেকে সরান')}
            onClick={() => onRemoveParty(party)}
          >
            <Trash2 size={16} aria-hidden="true" />
            <span>{t('Remove', 'সরান')}</span>
          </button>
        </>
      }
    />
  );
};

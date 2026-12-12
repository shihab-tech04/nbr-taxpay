import type { RefObject } from 'react';
import type { LucideIcon } from 'lucide-react';
import { FolderOpen, UserRound, UsersRound, WalletCards } from 'lucide-react';
import type { Language } from '../../../types/tax';

interface EntryChoiceOption {
  readonly id: 'TAX_WITH_RETURN' | 'OTHER_TAX';
  readonly Icon: LucideIcon;
  readonly en: string;
  readonly bn: string;
  readonly detailEn: string;
  readonly detailBn: string;
}

interface PaymentPayerChoiceContentProps {
  language: Language;
  payerHeadingRef: RefObject<HTMLHeadingElement | null>;
  payerForSelf: boolean | null;
  topLevel: 'TAX_WITH_RETURN' | 'OTHER_TAX' | null;
  multiBeneficiaryPrefill: boolean;
  alreadySignedIn: boolean;
  accountLoading: boolean;
  selectedAccess: 'guest' | 'account' | null;
  hasVerifiedUser: boolean;
  entryChoices: readonly EntryChoiceOption[];
  onSelectPayerForSelf: (own: boolean) => void;
  onSelectTopLevel: (choice: 'TAX_WITH_RETURN' | 'OTHER_TAX') => void;
  onSelectAccess: (access: 'guest' | 'account') => void;
  onResumeSavedDrafts: () => void;
}

export function PaymentPayerChoiceContent({
  language,
  payerHeadingRef,
  payerForSelf,
  topLevel,
  multiBeneficiaryPrefill,
  alreadySignedIn,
  accountLoading,
  selectedAccess,
  hasVerifiedUser,
  entryChoices,
  onSelectPayerForSelf,
  onSelectTopLevel,
  onSelectAccess,
  onResumeSavedDrafts,
}: PaymentPayerChoiceContentProps) {
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);

  return (
    <>
      <h3 ref={payerHeadingRef} tabIndex={-1} id="tax-service-choice-question" className="tax-service-choice__payer-focus">
        {tr('Whose tax liability are you settling?', 'আপনি কার করদায় পরিশোধ করছেন?')}
      </h3>
      <div
        className="tax-service-choice__grid tax-service-choice__payer-grid"
        role="group"
        aria-label={tr('Taxpayer relationship', 'করদাতার সঙ্গে সম্পর্ক')}
      >
        {[
          {
            own: true,
            Icon: UserRound,
            en: 'My tax liability',
            bn: 'আমার করদায়',
            detailEn: 'Pay tax for myself.',
            detailBn: 'নিজের কর পরিশোধ করুন।',
          },
          {
            own: false,
            Icon: UsersRound,
            en: 'Facilitate another taxpayer’s payment',
            bn: 'অন্য করদাতার কর পরিশোধে সহায়তা করুন',
            detailEn: 'Pay on behalf of another taxpayer.',
            detailBn: 'অন্য করদাতার পক্ষে কর পরিশোধ করুন।',
          },
        ].map(({ own, Icon, en, bn: bangla, detailEn, detailBn }) => (
          <button
            type="button"
            key={String(own)}
            aria-pressed={payerForSelf === own}
            data-payer-relationship={own ? 'SELF' : 'OTHER'}
            className="tax-service-choice__card"
            onClick={() => onSelectPayerForSelf(own)}
          >
            <span className="tax-service-choice__icon">
              <Icon size={23} strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="tax-service-choice__copy">
              <strong>{tr(en, bangla)}</strong>
              <span className="tax-service-choice__description">{tr(detailEn, detailBn)}</span>
            </span>
            <span className="tax-service-choice__radio" aria-hidden="true">
              <span />
            </span>
          </button>
        ))}
      </div>

      {payerForSelf !== null && (
        <div className="tax-service-choice__progressive-section" data-entry-section="tax">
          <h3 id="tax-service-type-heading" className="tax-service-choice__entry-heading">
            {tr('Which tax would you like to pay?', 'কোন ধরনের কর পরিশোধ করতে চান?')}
          </h3>
          <div
            className="tax-service-choice__grid tax-service-choice__tax-grid"
            role="group"
            aria-labelledby="tax-service-type-heading"
          >
            {entryChoices.map(({ id, Icon, en, bn: bangla, detailEn, detailBn }) => (
              <button
                type="button"
                key={id}
                aria-pressed={topLevel === id}
                data-payment-entry={id}
                className="tax-service-choice__card"
                disabled={multiBeneficiaryPrefill && id !== 'OTHER_TAX'}
                onClick={() => {
                  if (!multiBeneficiaryPrefill) onSelectTopLevel(id);
                }}
              >
                <span className="tax-service-choice__icon">
                  <Icon size={23} strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className="tax-service-choice__copy">
                  <strong>{tr(en, bangla)}</strong>
                  <span className="tax-service-choice__description">{tr(detailEn, detailBn)}</span>
                </span>
                <span className="tax-service-choice__radio" aria-hidden="true">
                  <span />
                </span>
              </button>
            ))}
            {multiBeneficiaryPrefill && (
              <p role="status" className="col-span-full rounded-lg border border-taxpay-primary/30 bg-taxpay-light p-3 text-sm text-taxpay-dark">
                {tr(
                  'Multiple saved taxpayers are selected. Their payment heads and amounts will be allocated separately in Other Tax.',
                  'একাধিক সংরক্ষিত করদাতা নির্বাচিত। Other Tax-এ প্রত্যেকের খাত ও পরিমাণ আলাদাভাবে নির্ধারণ করা হবে।'
                )}
              </p>
            )}
          </div>
        </div>
      )}

      {payerForSelf !== null && topLevel !== null && !alreadySignedIn && !accountLoading && (
        <div className="tax-service-choice__progressive-section" data-entry-section="access">
          <h3 id="tax-service-access-heading" className="tax-service-choice__entry-heading">
            {tr('How would you like to continue?', 'কীভাবে এগিয়ে যেতে চান?')}
          </h3>
          <div className="tax-service-choice__access-options" role="group" aria-labelledby="tax-service-access-heading">
            {[
              {
                id: 'account' as const,
                Icon: UserRound,
                en: 'Login payment',
                bn: 'লগইন পেমেন্ট',
                detailEn: 'Use your account details and records.',
                detailBn: 'অ্যাকাউন্টের তথ্য ও রেকর্ড ব্যবহার করুন।',
              },
              {
                id: 'guest' as const,
                Icon: WalletCards,
                en: 'Walk-in payment',
                bn: 'ওয়াক-ইন পেমেন্ট',
                detailEn: 'Enter your details and make this payment.',
                detailBn: 'আপনার তথ্য দিয়ে এই কর পরিশোধ করুন।',
              },
            ].map(({ id, Icon, en, bn: bangla, detailEn, detailBn }) => (
              <button
                type="button"
                key={id}
                className="tax-service-choice__access-option"
                aria-pressed={selectedAccess === id}
                data-payment-access={id.toUpperCase()}
                onClick={() => onSelectAccess(id)}
              >
                <span className="tax-service-choice__access-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="tax-service-choice__access-copy">
                  <strong>{tr(en, bangla)}</strong>
                  <small>{tr(detailEn, detailBn)}</small>
                </span>
                <span className="tax-service-choice__access-radio" aria-hidden="true">
                  <span />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {payerForSelf !== null && topLevel !== null && hasVerifiedUser && (
        <button type="button" className="tax-service-choice__saved-drafts" onClick={onResumeSavedDrafts}>
          <FolderOpen size={17} aria-hidden="true" />
          {tr('Resume a saved payment draft', 'সংরক্ষিত পেমেন্ট খসড়া চালু করুন')}
        </button>
      )}
    </>
  );
}

import React from 'react';
import { Plus, X } from 'lucide-react';
import { SAMPLE_BD_PASSPORTS, type TravelPassenger } from '../../../data/travelTax2026';
import { UiButton, UiInput } from '../../ui/Controls';
import { TaxpayerIdentityDetailCard } from '../../ui/TaxpayerIdentityCard';
import { scrollPassengerActionIntoView, translateTravel, type PassengerIdentityIssue } from './helpers';

interface TravelTaxBdPassportFieldsProps {
  language: 'en' | 'bn';
  item: TravelPassenger;
  passengers: TravelPassenger[];
  normalizedPassport: string;
  passportAlreadyAdded: boolean;
  passengerFieldIssue: PassengerIdentityIssue | null;
  passportSuggestionsFor: string | null;
  canShowAddPassenger: boolean;
  pendingConfirmationId: string | null;
  passportPointerFocus: React.MutableRefObject<boolean>;
  errorFocusRevision: React.MutableRefObject<number>;
  medicalAssessmentControl: React.ReactNode;
  medicalAssessmentNotice: React.ReactNode;
  onSetPassportSuggestionsFor: (id: string | null) => void;
  onSetPassengerIssue: (issue: PassengerIdentityIssue | null) => void;
  onSetEditingPassengerId: (id: string | null) => void;
  onShowError: (message: string) => void;
  onChangePassenger: (id: string, patch: Partial<TravelPassenger>) => void;
  onConfirmCheckedPassenger: (item: TravelPassenger) => void;
}

export const TravelTaxBdPassportFields: React.FC<TravelTaxBdPassportFieldsProps> = ({
  language,
  item,
  passengers,
  normalizedPassport,
  passportAlreadyAdded,
  passengerFieldIssue,
  passportSuggestionsFor,
  canShowAddPassenger,
  pendingConfirmationId,
  passportPointerFocus,
  errorFocusRevision,
  medicalAssessmentControl,
  medicalAssessmentNotice,
  onSetPassportSuggestionsFor,
  onSetPassengerIssue,
  onSetEditingPassengerId,
  onShowError,
  onChangePassenger,
  onConfirmCheckedPassenger,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  const availableSamples = SAMPLE_BD_PASSPORTS.filter(sample =>
    sample.passport.includes(normalizedPassport) && !passengers.some(other =>
      other.id !== item.id && other.passport.trim().toUpperCase() === sample.passport));

  return (
    <>
      <div className="travel-flow__passport-row">
        <div className="travel-flow__field travel-flow__passport-input">
          <label htmlFor={'travel-passport-' + item.id}>{tr('Passport number', 'পাসপোর্ট নম্বর')} *</label>
          <div className="travel-flow__passport-entry">
            <UiInput
              id={'travel-passport-' + item.id}
              role="combobox"
              aria-autocomplete="list"
              aria-controls={'travel-passport-suggestions-' + item.id}
              aria-expanded={passportSuggestionsFor === item.id}
              aria-invalid={passportAlreadyAdded || passengerFieldIssue?.field === 'passport'}
              aria-describedby={[
                passportAlreadyAdded ? 'travel-passport-duplicate-' + item.id : null,
                passengerFieldIssue?.field === 'passport' ? 'travel-passenger-issue-' + item.id : null,
              ].filter(Boolean).join(' ') || undefined}
              value={item.passport}
              maxLength={20}
              autoComplete="off"
              onPointerDown={event => {
                passportPointerFocus.current = document.activeElement !== event.currentTarget;
              }}
              onPointerUp={() => { passportPointerFocus.current = false; }}
              onPointerCancel={() => { passportPointerFocus.current = false; }}
              onFocus={() => {
                errorFocusRevision.current += 1;
                const pointerFocus = passportPointerFocus.current;
                passportPointerFocus.current = false;
                if (!pointerFocus) onSetPassportSuggestionsFor(passportAlreadyAdded ? null : item.id);
              }}
              onClick={() => {
                passportPointerFocus.current = false;
                if (!passportAlreadyAdded) onSetPassportSuggestionsFor(item.id);
              }}
              onKeyDown={event => {
                if (event.key === 'Escape' && passportSuggestionsFor === item.id) {
                  event.preventDefault();
                  event.stopPropagation();
                  onSetPassportSuggestionsFor(null);
                  return;
                }
                if (event.key === 'ArrowDown' && passportSuggestionsFor === item.id) {
                  event.preventDefault();
                  document.querySelector<HTMLElement>('#travel-passport-suggestions-' + item.id + ' [role="option"]')?.focus();
                }
              }}
              onChange={event => {
                const typedPassport = event.target.value.toUpperCase().replace(/\s+/g, '');
                const alreadyAdded = passengers.some(other =>
                  other.id !== item.id && other.passport.trim().toUpperCase() === typedPassport);
                onChangePassenger(item.id, {
                  passport: typedPassport,
                  name: '',
                  birthDate: '',
                  identitySource: 'PENDING',
                  medicalPortReferral: false,
                });
                onSetPassportSuggestionsFor(alreadyAdded || typedPassport.length >= 10 ? null : item.id);
              }}
              placeholder={tr('Select or enter a sample passport', 'একটি নমুনা পাসপোর্ট নির্বাচন বা লিখুন')}
            />
            {item.passport && (
              <UiButton
                variant="quiet"
                className="travel-flow__passport-clear"
                aria-label={tr('Clear passport', 'পাসপোর্ট মুছুন')}
                title={tr('Clear passport', 'পাসপোর্ট মুছুন')}
                onClick={() => {
                  onChangePassenger(item.id, {
                    passport: '',
                    name: '',
                    birthDate: '',
                    identitySource: 'PENDING',
                    medicalPortReferral: false,
                  });
                  onSetPassportSuggestionsFor(null);
                  requestAnimationFrame(() => document.getElementById('travel-passport-' + item.id)?.focus());
                }}
              >
                <X size={17} aria-hidden="true" />
              </UiButton>
            )}
          </div>
          {passportAlreadyAdded && (
            <p className="travel-flow__inline-error" role="status" id={'travel-passport-duplicate-' + item.id}>
              {tr('Passport already added.', 'পাসপোর্ট ইতিমধ্যে যোগ করা হয়েছে।')}
            </p>
          )}
        </div>
        <div className="travel-flow__field travel-flow__passport-action">
          <UiButton
            id={'travel-lookup-' + item.id}
            variant="primary"
            disabled={normalizedPassport.length < 6}
            onClick={() => {
              onSetPassportSuggestionsFor(null);
              if (passportAlreadyAdded) {
                const message = tr('Passport already added.', 'পাসপোর্ট ইতিমধ্যে যোগ করা হয়েছে।');
                onSetPassengerIssue(null);
                onShowError(message);
                requestAnimationFrame(() => requestAnimationFrame(() =>
                  document.getElementById('travel-passport-' + item.id)?.focus()));
                return;
              }
              const sample = SAMPLE_BD_PASSPORTS.find(entry => entry.passport === normalizedPassport);
              if (!sample) {
                onShowError(tr(
                  'This passport is not in the ten sample records. Government verification is not connected.',
                  'এই পাসপোর্টটি ১০টি নমুনা রেকর্ডে নেই। সরকারি যাচাই সংযুক্ত নয়।',
                ));
                return;
              }
              onChangePassenger(item.id, {
                name: sample.name,
                birthDate: sample.birthDate,
                country: 'Bangladesh',
                identitySource: 'PASSPORT_SAMPLE',
              });
              onSetEditingPassengerId(item.id);
              scrollPassengerActionIntoView(item.id, '.travel-flow__confirm-passenger', true);
            }}
          >
            {tr('Check Passport', 'পাসপোর্ট যাচাই করুন')}
          </UiButton>
        </div>
        {passportSuggestionsFor === item.id && (
          <div
            className="travel-flow__passport-suggestions"
            id={'travel-passport-suggestions-' + item.id}
            popover="manual"
            role="listbox"
            aria-label={tr('Available sample passports', 'উপলব্ধ নমুনা পাসপোর্ট')}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                document.getElementById('travel-passport-' + item.id)?.focus();
                onSetPassportSuggestionsFor(null);
                return;
              }
              if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
              const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
              const current = options.indexOf(document.activeElement as HTMLButtonElement);
              if (!options.length || current < 0) return;
              event.preventDefault();
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
                : event.key === 'ArrowDown' ? (current + 1) % options.length
                  : (current + options.length - 1) % options.length;
              options[next].focus();
            }}
          >
            <p className="travel-flow__passport-suggestions-heading" role="presentation">
              {tr('Sample passport numbers', 'নমুনা পাসপোর্ট নম্বর')}
            </p>
            {availableSamples.map(sample => (
              <button
                type="button"
                role="option"
                aria-selected={item.passport === sample.passport}
                key={sample.passport}
                onMouseDown={event => event.preventDefault()}
                onClick={() => {
                  onChangePassenger(item.id, {
                    passport: sample.passport,
                    name: '',
                    birthDate: '',
                    identitySource: 'PENDING',
                  });
                  onSetPassportSuggestionsFor(null);
                }}
              >
                <span>{sample.passport}</span><span>{tr('Sample', 'নমুনা')}</span>
              </button>
            ))}
            {availableSamples.length === 0 && (
              <p className="travel-flow__passport-no-results" role="presentation">
                {passportAlreadyAdded
                  ? tr('Passport already added.', 'পাসপোর্ট ইতিমধ্যে যোগ করা হয়েছে।')
                  : tr('No available sample passports.', 'কোনো উপলব্ধ নমুনা পাসপোর্ট নেই।')}
              </p>
            )}
          </div>
        )}
      </div>
      {item.identitySource === 'PASSPORT_SAMPLE' && (
        <TaxpayerIdentityDetailCard
          variant="lookup"
          as="section"
          className="travel-flow__identity-card travel-flow__identity-card--compact"
          testId="travel-passport-search-result"
          ariaLabel={tr('Passenger details', 'যাত্রীর তথ্য')}
          fields={[
            { key: 'name', label: tr('Passenger name', 'যাত্রীর নাম'), value: item.name, ddTestId: 'travel-passenger-name-' + item.id },
            { key: 'passport', label: tr('Passport number', 'পাসপোর্ট নম্বর'), value: item.passport },
            { key: 'birthDate', label: tr('Date of birth', 'জন্মতারিখ'), value: item.birthDate, ddTestId: 'travel-passenger-birth-' + item.id },
            { key: 'nationality', label: tr('Nationality', 'জাতীয়তা'), value: tr('Bangladeshi', 'বাংলাদেশি') },
          ]}
          footer={
            <>
              {medicalAssessmentControl}
              {medicalAssessmentNotice}
              {canShowAddPassenger && pendingConfirmationId === item.id && (
                <div className="travel-flow__confirm-row">
                  <UiButton
                    variant="outline"
                    className="travel-flow__add-member travel-flow__confirm-passenger"
                    onClick={() => onConfirmCheckedPassenger(item)}
                  >
                    <Plus size={17} aria-hidden="true" />
                    {tr('Add passenger', 'যাত্রী যোগ করুন')}
                  </UiButton>
                </div>
              )}
            </>
          }
        />
      )}
    </>
  );
};

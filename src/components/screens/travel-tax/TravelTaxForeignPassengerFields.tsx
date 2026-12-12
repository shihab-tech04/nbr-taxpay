import React from 'react';
import { X } from 'lucide-react';
import type { TravelPassenger } from '../../../data/travelTax2026';
import { translateTravel, type PassengerIdentityIssue } from './helpers';

interface TravelTaxForeignPassengerFieldsProps {
  language: 'en' | 'bn';
  item: TravelPassenger;
  travelDate: string;
  passengerFieldIssue: PassengerIdentityIssue | null;
  medicalAssessmentControl: React.ReactNode;
  medicalAssessmentNotice: React.ReactNode;
  onSetPassportSuggestionsFor: (id: string | null) => void;
  onChangePassenger: (id: string, patch: Partial<TravelPassenger>) => void;
}

export const TravelTaxForeignPassengerFields: React.FC<TravelTaxForeignPassengerFieldsProps> = ({
  language,
  item,
  travelDate,
  passengerFieldIssue,
  medicalAssessmentControl,
  medicalAssessmentNotice,
  onSetPassportSuggestionsFor,
  onChangePassenger,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  return (
    <>
      <div className="travel-flow__field">
        <label htmlFor={'travel-passport-' + item.id}>{tr('Passport number', 'পাসপোর্ট নম্বর')} *</label>
        <div className="travel-flow__passport-entry">
          <input
            id={'travel-passport-' + item.id}
            value={item.passport}
            maxLength={20}
            autoComplete="off"
            aria-invalid={passengerFieldIssue?.field === 'passport'}
            aria-describedby={passengerFieldIssue?.field === 'passport' ? 'travel-passenger-issue-' + item.id : undefined}
            onChange={event => onChangePassenger(item.id, {
              passport: event.target.value.toUpperCase().replace(/\s+/g, ''),
              medicalPortReferral: false,
            })}
            placeholder={tr('Enter passport number', 'পাসপোর্ট নম্বর লিখুন')}
          />
          {item.passport && (
            <button
              type="button"
              className="travel-flow__passport-clear"
              aria-label={tr('Clear passport', 'পাসপোর্ট মুছুন')}
              title={tr('Clear passport', 'পাসপোর্ট মুছুন')}
              onClick={() => {
                onChangePassenger(item.id, { passport: '', medicalPortReferral: false });
                onSetPassportSuggestionsFor(null);
                requestAnimationFrame(() => document.getElementById('travel-passport-' + item.id)?.focus());
              }}
            >
              <X size={17} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="travel-flow__field">
        <label htmlFor={'travel-name-' + item.id}>{tr('Passenger name as on passport', 'পাসপোর্ট অনুযায়ী নাম')} *</label>
        <input
          id={'travel-name-' + item.id}
          maxLength={100}
          value={item.name}
          aria-invalid={passengerFieldIssue?.field === 'name'}
          aria-describedby={passengerFieldIssue?.field === 'name' ? 'travel-passenger-issue-' + item.id : undefined}
          onChange={event => onChangePassenger(item.id, { name: event.target.value.toUpperCase() })}
          placeholder={tr('Enter full name', 'পূর্ণ নাম লিখুন')}
        />
      </div>
      <div className="travel-flow__field">
        <label htmlFor={'travel-birth-date-' + item.id}>{tr('Date of birth', 'জন্মতারিখ')} *</label>
        <input
          id={'travel-birth-date-' + item.id}
          type="date"
          value={item.birthDate}
          aria-invalid={passengerFieldIssue?.field === 'birth-date'}
          aria-describedby={passengerFieldIssue?.field === 'birth-date' ? 'travel-passenger-issue-' + item.id : undefined}
          max={travelDate || undefined}
          onChange={event => onChangePassenger(item.id, { birthDate: event.target.value })}
        />
      </div>
      <div className="travel-flow__field">
        <label htmlFor={'travel-country-' + item.id}>{tr('Country of nationality', 'জাতীয়তার দেশ')} *</label>
        <input
          id={'travel-country-' + item.id}
          maxLength={80}
          value={item.country}
          aria-invalid={passengerFieldIssue?.field === 'country'}
          aria-describedby={passengerFieldIssue?.field === 'country' ? 'travel-passenger-issue-' + item.id : undefined}
          onChange={event => onChangePassenger(item.id, { country: event.target.value })}
          placeholder={tr('Enter country', 'দেশ লিখুন')}
        />
      </div>
      {item.passport.trim().length >= 6 && medicalAssessmentControl}
      {medicalAssessmentNotice}
    </>
  );
};

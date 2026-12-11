import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Flag, Globe2, Plus, Search, Trash2, X } from 'lucide-react';
import {
  SAMPLE_BD_PASSPORTS,
  assessTravelPassenger,
  type TravelPassenger,
  type TravellerNationality,
} from '../../../data/travelTax2026';
import { SelectedIdentityRail } from '../../ui/SelectedIdentityRail';
import { TaxpayerIdentityCard, TaxpayerIdentityDetailCard } from '../../ui/TaxpayerIdentityCard';
import {
  formatTravelAgeExplanation,
  maskPassport,
  scrollPassengerActionIntoView,
  translateTravel,
  type PassengerIdentityIssue,
} from './helpers';

interface TravelTaxPassengerWorkspaceProps {
  language: 'en' | 'bn';
  unitRate: number;
  travelDate: string;
  passengers: TravelPassenger[];
  confirmedPassengerIds: string[];
  pendingPassenger: TravelPassenger | null;
  pendingConfirmationId: string | null;
  canShowAddPassenger: boolean;
  editBackup: { passenger: TravelPassenger; wasConfirmed: boolean } | null;
  passengerIssue: PassengerIdentityIssue | null;
  passportSuggestionsFor: string | null;
  errorFocusRevision: React.MutableRefObject<number>;
  onSetPassportSuggestionsFor: (id: string | null) => void;
  onSetPassengerIssue: (issue: PassengerIdentityIssue | null) => void;
  onSetEditingPassengerId: (id: string | null) => void;
  onShowError: (message: string) => void;
  onChangePassenger: (id: string, patch: Partial<TravelPassenger>) => void;
  onChangePassengerType: (id: string, nationality: TravellerNationality) => void;
  onConfirmCheckedPassenger: (item: TravelPassenger) => void;
  onCancelPassengerEdit: () => void;
  onBeginPassengerEdit: (person: TravelPassenger) => void;
  onRemoveTravelPassenger: (person: TravelPassenger) => void;
  onBeginNewPassenger: (nationality?: TravellerNationality, passport?: string) => void;
}

export const TravelTaxPassengerWorkspace: React.FC<TravelTaxPassengerWorkspaceProps> = ({
  language,
  unitRate,
  travelDate,
  passengers,
  confirmedPassengerIds,
  pendingPassenger,
  pendingConfirmationId,
  canShowAddPassenger,
  editBackup,
  passengerIssue,
  passportSuggestionsFor,
  errorFocusRevision,
  onSetPassportSuggestionsFor,
  onSetPassengerIssue,
  onSetEditingPassengerId,
  onShowError,
  onChangePassenger,
  onChangePassengerType,
  onConfirmCheckedPassenger,
  onCancelPassengerEdit,
  onBeginPassengerEdit,
  onRemoveTravelPassenger,
  onBeginNewPassenger,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  const passportPointerFocus = useRef(false);

  // The native manual popover is in the browser top layer, not the modal's
  // scroll layout. It remains a DOM child of the combobox for keyboard and
  // dialog focus semantics, but cannot contribute to content/scroll height.
  useLayoutEffect(() => {
    if (!passportSuggestionsFor) return;
    const field = document.getElementById('travel-passport-' + passportSuggestionsFor);
    const row = field?.closest<HTMLElement>('.travel-flow__passport-row');
    const popup = document.getElementById('travel-passport-suggestions-' + passportSuggestionsFor);
    if (!field || !row || !popup) return;
    const viewport = window.visualViewport;
    const position = () => {
      if (!row.isConnected || !popup.isConnected) return;
      const anchor = field.getBoundingClientRect();
      const rowBox = row.getBoundingClientRect();
      const leftEdge = (viewport?.offsetLeft ?? 0) + 8;
      const topEdge = (viewport?.offsetTop ?? 0) + 8;
      const rightEdge = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth) - 8;
      const bottomEdge = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 8;
      const below = Math.max(0, bottomEdge - anchor.bottom - 4);
      const above = Math.max(0, anchor.top - topEdge - 4);
      const max = window.innerWidth <= 560 ? 190 : 210;
      const placement = below >= Math.min(max, 100) || below >= above ? 'below' : 'above';
      const width = Math.min(rowBox.width, rightEdge - leftEdge);
      Object.assign(popup.style, {
        left: Math.max(leftEdge, Math.min(rowBox.left, rightEdge - width)) + 'px',
        width: width + 'px',
        maxHeight: Math.floor(Math.min(max, placement === 'below' ? below : above)) + 'px',
        top: placement === 'below' ? anchor.bottom + 4 + 'px' : 'auto',
        bottom: placement === 'above' ? window.innerHeight - anchor.top + 4 + 'px' : 'auto',
      });
      popup.dataset.placement = placement;
    };
    position();
    popup.setAttribute('popover', 'manual');
    popup.showPopover();
    const frame = requestAnimationFrame(position);
    const observer = new ResizeObserver(position);
    observer.observe(row);
    observer.observe(field);
    const dialog = row.closest<HTMLElement>('.taxpay-modal');
    if (dialog) observer.observe(dialog);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
      if (popup.matches(':popover-open')) popup.hidePopover();
    };
  }, [passportSuggestionsFor]);

  // Dismiss the existing on-focus ten-sample picker without changing focus
  // or rerendering the modal between pointerdown and click.
  useEffect(() => {
    if (!passportSuggestionsFor) return;
    const field = document.getElementById('travel-passport-' + passportSuggestionsFor);
    const options = document.getElementById('travel-passport-suggestions-' + passportSuggestionsFor);
    const isOutside = (node: EventTarget | null) =>
      node instanceof Node && !field?.contains(node) && !options?.contains(node);
    const onOutsideClick = (event: MouseEvent) => {
      if (isOutside(event.target)) onSetPassportSuggestionsFor(null);
    };
    const onFocusMoved = (event: FocusEvent) => {
      if (!isOutside(event.target)) return;
      requestAnimationFrame(() => {
        if (isOutside(document.activeElement)) onSetPassportSuggestionsFor(null);
      });
    };
    document.addEventListener('click', onOutsideClick);
    document.addEventListener('focusin', onFocusMoved);
    return () => {
      document.removeEventListener('click', onOutsideClick);
      document.removeEventListener('focusin', onFocusMoved);
    };
  }, [passportSuggestionsFor, onSetPassportSuggestionsFor]);

  const renderPassengerEditor = (item: TravelPassenger, index: number) => {
    const panelId = 'travel-passenger-panel-' + item.id;
    const assessment = assessTravelPassenger(item, unitRate, travelDate);
    const normalizedPassport = item.passport.trim().toUpperCase();
    const passengerFieldIssue = passengerIssue?.id === item.id ? passengerIssue : null;
    const passportAlreadyAdded = !!normalizedPassport && passengers.some(other =>
      other.id !== item.id && other.passport.trim().toUpperCase() === normalizedPassport);
    const availableSamples = SAMPLE_BD_PASSPORTS.filter(sample =>
      sample.passport.includes(normalizedPassport) && !passengers.some(other =>
        other.id !== item.id && other.passport.trim().toUpperCase() === sample.passport));
    const medicalAssessmentControl = (
      <div className="travel-passenger-workspace__medical" data-testid="travel-passenger-medical-control">
        <label className="travel-flow__check" htmlFor={'travel-medical-' + item.id}>
          <input
            id={'travel-medical-' + item.id}
            type="checkbox"
            checked={item.medicalPortReferral}
            onChange={event => onChangePassenger(item.id, { medicalPortReferral: event.target.checked })}
          />
          <span>
            {tr(
              'Request manual medical assessment at departure port',
              'বন্দরে সরাসরি চিকিৎসাজনিত মূল্যায়নের অনুরোধ',
            )}
          </span>
        </label>
      </div>
    );
    const medicalAssessmentNotice = item.medicalPortReferral && (
      <p role="status" data-testid="travel-manual-assessment-blocker" className="travel-flow__medical-note">
        {tr(
          'Manual medical assessment is required at the departure port. Online Continue is unavailable. Bring supporting documents, or untick this option if you selected it by mistake.',
          'চিকিৎসাজনিত যাচাই বন্দরে সরাসরি করতে হবে। অনলাইনে এগোনো যাবে না। প্রয়োজনীয় কাগজপত্র আনুন অথবা ভুল করে নির্বাচন করলে টিক তুলে দিন।',
        )}
      </p>
    );

    return (
      <>
        <div
          className="travel-flow__passenger-tabs"
          role="tablist"
          aria-label={tr('Passenger type for passenger ', 'যাত্রীর ধরন, যাত্রী ') + (index + 1)}
        >
          {([
            ['BD', tr('Bangladeshi passenger', 'বাংলাদেশি যাত্রী'), Flag],
            ['FOREIGN', tr('Foreign passenger', 'বিদেশি যাত্রী'), Globe2],
          ] as const).map(([nationality, label, Icon]) => (
            <button
              key={nationality}
              type="button"
              role="tab"
              id={'travel-passenger-tab-' + item.id + '-' + nationality}
              aria-controls={panelId}
              aria-selected={item.nationality === nationality}
              tabIndex={item.nationality === nationality ? 0 : -1}
              className={'travel-flow__passenger-tab' + (item.nationality === nationality ? ' travel-flow__passenger-tab--active' : '')}
              onClick={() => item.nationality !== nationality && onChangePassengerType(item.id, nationality)}
              onKeyDown={event => {
                if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const next: TravellerNationality = event.key === 'Home' ? 'BD' : event.key === 'End'
                  ? 'FOREIGN' : item.nationality === 'BD' ? 'FOREIGN' : 'BD';
                if (next !== item.nationality) onChangePassengerType(item.id, next);
                requestAnimationFrame(() => document.getElementById(
                  'travel-passenger-tab-' + item.id + '-' + next)?.focus());
              }}
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={'travel-passenger-tab-' + item.id + '-' + item.nationality}
          className="travel-flow__passenger-panel"
        >
          <div className="travel-flow__fields">
            {item.nationality === 'BD' ? (
              <>
                <div className="travel-flow__passport-row">
                  <div className="travel-flow__field travel-flow__passport-input">
                    <label htmlFor={'travel-passport-' + item.id}>{tr('Passport number', 'পাসপোর্ট নম্বর')} *</label>
                    <div className="travel-flow__passport-entry">
                      <input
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
                        <button
                          type="button"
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
                        </button>
                      )}
                    </div>
                    {passportAlreadyAdded && (
                      <p className="travel-flow__inline-error" role="status" id={'travel-passport-duplicate-' + item.id}>
                        {tr('Passport already added.', 'পাসপোর্ট ইতিমধ্যে যোগ করা হয়েছে।')}
                      </p>
                    )}
                  </div>
                  <div className="travel-flow__field travel-flow__passport-action">
                    <button
                      id={'travel-lookup-' + item.id}
                      type="button"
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
                    </button>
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
                            <button
                              type="button"
                              className="travel-flow__add-member travel-flow__confirm-passenger"
                              onClick={() => onConfirmCheckedPassenger(item)}
                            >
                              <Plus size={17} aria-hidden="true" />
                              {tr('Add passenger', 'যাত্রী যোগ করুন')}
                            </button>
                          </div>
                        )}
                      </>
                    }
                  />
                )}
              </>
            ) : (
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
            )}
          </div>
          {assessment && <p className="travel-flow__age-reason">{formatTravelAgeExplanation(language, assessment.age)}</p>}
        </div>
      </>
    );
  };

  return (
    <div
      className="travel-passenger-workspace"
      aria-label={tr('Passenger information', 'যাত্রীর তথ্য')}
      data-testid="travel-passenger-list"
    >
      <section className="travel-passenger-workspace__editor">
        <h2>{tr('Add passenger', 'যাত্রী যোগ করুন')}</h2>
        {pendingPassenger && passengers.length > 1 && !editBackup && (
          <button
            className="travel-flow__edit travel-passenger-workspace__cancel-editor"
            type="button"
            onClick={() => onRemoveTravelPassenger(pendingPassenger)}
          >
            {tr('Cancel adding', 'যোগ করা বাতিল করুন')}
          </button>
        )}
        <p className="travel-passenger-workspace__help">
          {tr('Enter a passport number and search.', 'পাসপোর্ট নম্বর লিখে অনুসন্ধান করুন।')}
        </p>
        {pendingPassenger ? (() => {
          const item = pendingPassenger;
          const index = passengers.findIndex(p => p.id === item.id);
          return (
            <div className="travel-passenger-workspace__entry" data-passenger-id={item.id} data-complete="false">
              {renderPassengerEditor(item, index)}
              {passengerIssue?.id === item.id && (
                <p id={'travel-passenger-issue-' + item.id} className="travel-flow__inline-error" role="alert">
                  {passengerIssue.message}
                </p>
              )}
              {editBackup?.passenger.id === item.id && (
                <button className="travel-flow__edit" type="button" onClick={onCancelPassengerEdit}>
                  {tr('Cancel edit', 'সম্পাদনা বাতিল')}
                </button>
              )}
              {item.nationality === 'FOREIGN' && canShowAddPassenger && pendingConfirmationId === item.id && (
                <div className="travel-flow__confirm-row">
                  <button
                    type="button"
                    className="travel-flow__add-member travel-flow__confirm-passenger"
                    onClick={() => onConfirmCheckedPassenger(item)}
                  >
                    <Plus size={17} aria-hidden="true" />
                    {tr('Add passenger', 'যাত্রী যোগ করুন')}
                  </button>
                </div>
              )}
            </div>
          );
        })() : (
          <div className="travel-passenger-workspace__blank">
            <div className="travel-flow__passenger-tabs" role="group">
              <button
                type="button"
                className="travel-flow__passenger-tab travel-flow__passenger-tab--active"
                onClick={() => onBeginNewPassenger('BD')}
              >
                {tr('Bangladeshi', 'বাংলাদেশি')}
              </button>
              <button
                type="button"
                className="travel-flow__passenger-tab"
                onClick={() => onBeginNewPassenger('FOREIGN')}
              >
                {tr('Foreign', 'বিদেশি')}
              </button>
            </div>
            <div className="travel-flow__passport-row">
              <div className="travel-flow__field">
                <label htmlFor="travel-new-passport">{tr('Passport number', 'পাসপোর্ট নম্বর')} *</label>
                <input
                  id="travel-new-passport"
                  value=""
                  placeholder={tr('Enter passport number', 'পাসপোর্ট নম্বর লিখুন')}
                  onFocus={() => onBeginNewPassenger('BD')}
                  onChange={event => onBeginNewPassenger('BD', event.target.value)}
                />
              </div>
              <button type="button" disabled className="travel-passenger-workspace__search">
                <Search size={17} />
                {tr('Search', 'অনুসন্ধান')}
              </button>
            </div>
            <div className="travel-passenger-workspace__empty-search">
              <Search size={23} />
              <span>
                {tr(
                  'Search another passport to add a passenger.',
                  'আরেকজন যাত্রী যোগ করতে পাসপোর্ট অনুসন্ধান করুন।',
                )}
              </span>
            </div>
          </div>
        )}
      </section>
      <SelectedIdentityRail
        prefix="travel-passenger-workspace"
        label={tr('Passengers in this payment', 'এই পেমেন্টে যাত্রীরা')}
        count={confirmedPassengerIds.length}
        titleIconSize={18}
        emptyIconSize={19}
        emptyLabel={tr('No passengers added', 'কোনো যাত্রী যোগ করা হয়নি')}
      >
        {passengers
          .filter(item => confirmedPassengerIds.includes(item.id))
          .map((item, i) => (
            <TaxpayerIdentityCard
              key={item.id}
              className="travel-passenger-workspace__person"
              identityClassName="travel-passenger-workspace__copy"
              dataAttributes={{ 'data-passenger-id': item.id, 'data-complete': 'true' }}
              avatar={<span className="travel-passenger-workspace__avatar">{i + 1}</span>}
              name={
                <>
                  {item.name} · {item.nationality === 'BD' ? tr('Bangladeshi', 'বাংলাদেশি') : tr('Foreign', 'বিদেশি')}
                </>
              }
              identifier={maskPassport(item.passport)}
              onEditName={() => onBeginPassengerEdit(item)}
              editNameAriaLabel={tr('Edit ', 'সম্পাদনা ') + item.name}
              actions={
                <button
                  className="travel-passenger-workspace__remove"
                  type="button"
                  aria-label={tr('Remove ', 'সরান ') + item.name}
                  onClick={() => onRemoveTravelPassenger(item)}
                >
                  <Trash2 size={17} />
                </button>
              }
            />
          ))}
      </SelectedIdentityRail>
    </div>
  );
};

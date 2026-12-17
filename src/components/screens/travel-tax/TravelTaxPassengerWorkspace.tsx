import React, { useRef } from 'react';
import { Flag, Globe2, Plus, Search, Trash2 } from 'lucide-react';
import {
  assessTravelPassenger,
  type TravelPassenger,
  type TravellerNationality,
} from '../../../data/travelTax2026';
import { UiButton, UiIconButton, UiInput } from '../../ui/Controls';
import { SelectedIdentityRail } from '../../ui/SelectedIdentityRail';
import { TaxpayerIdentityCard } from '../../ui/TaxpayerIdentityCard';
import { TravelTaxBdPassportFields } from './TravelTaxBdPassportFields';
import { TravelTaxForeignPassengerFields } from './TravelTaxForeignPassengerFields';
import { usePassportPopover } from './usePassportPopover';
import {
  formatTravelAgeExplanation,
  maskPassport,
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
  usePassportPopover(passportSuggestionsFor, onSetPassportSuggestionsFor);

  const renderPassengerEditor = (item: TravelPassenger, index: number) => {
    const panelId = 'travel-passenger-panel-' + item.id;
    const assessment = assessTravelPassenger(item, unitRate, travelDate);
    const normalizedPassport = item.passport.trim().toUpperCase();
    const passengerFieldIssue = passengerIssue?.id === item.id ? passengerIssue : null;
    const passportAlreadyAdded = !!normalizedPassport && passengers.some(other =>
      other.id !== item.id && other.passport.trim().toUpperCase() === normalizedPassport);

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
              <TravelTaxBdPassportFields
                language={language}
                item={item}
                passengers={passengers}
                normalizedPassport={normalizedPassport}
                passportAlreadyAdded={passportAlreadyAdded}
                passengerFieldIssue={passengerFieldIssue}
                passportSuggestionsFor={passportSuggestionsFor}
                canShowAddPassenger={canShowAddPassenger}
                pendingConfirmationId={pendingConfirmationId}
                passportPointerFocus={passportPointerFocus}
                errorFocusRevision={errorFocusRevision}
                medicalAssessmentControl={medicalAssessmentControl}
                medicalAssessmentNotice={medicalAssessmentNotice}
                onSetPassportSuggestionsFor={onSetPassportSuggestionsFor}
                onSetPassengerIssue={onSetPassengerIssue}
                onSetEditingPassengerId={onSetEditingPassengerId}
                onShowError={onShowError}
                onChangePassenger={onChangePassenger}
                onConfirmCheckedPassenger={onConfirmCheckedPassenger}
              />
            ) : (
              <TravelTaxForeignPassengerFields
                language={language}
                item={item}
                travelDate={travelDate}
                passengerFieldIssue={passengerFieldIssue}
                medicalAssessmentControl={medicalAssessmentControl}
                medicalAssessmentNotice={medicalAssessmentNotice}
                onSetPassportSuggestionsFor={onSetPassportSuggestionsFor}
                onChangePassenger={onChangePassenger}
              />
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
          <UiButton
            variant="outline"
            className="travel-flow__edit travel-passenger-workspace__cancel-editor"
            onClick={() => onRemoveTravelPassenger(pendingPassenger)}
          >
            {tr('Cancel adding', 'যোগ করা বাতিল করুন')}
          </UiButton>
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
                <UiButton variant="outline" className="travel-flow__edit" onClick={onCancelPassengerEdit}>
                  {tr('Cancel edit', 'সম্পাদনা বাতিল')}
                </UiButton>
              )}
              {item.nationality === 'FOREIGN' && canShowAddPassenger && pendingConfirmationId === item.id && (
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
                <UiInput
                  id="travel-new-passport"
                  value=""
                  placeholder={tr('Enter passport number', 'পাসপোর্ট নম্বর লিখুন')}
                  onFocus={() => onBeginNewPassenger('BD')}
                  onChange={event => onBeginNewPassenger('BD', event.target.value)}
                />
              </div>
              <UiButton variant="primary" disabled className="travel-passenger-workspace__search">
                <Search size={17} />
                {tr('Search', 'অনুসন্ধান')}
              </UiButton>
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
                <UiIconButton
                  variant="danger"
                  className="travel-passenger-workspace__remove"
                  aria-label={tr('Remove ', 'সরান ') + item.name}
                  title={tr('Remove passenger', 'যাত্রী সরান')}
                  onClick={() => onRemoveTravelPassenger(item)}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </UiIconButton>
              }
            />
          ))}
      </SelectedIdentityRail>
    </div>
  );
};

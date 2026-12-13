import React from 'react';
import { Pencil } from 'lucide-react';
import { LAND_PORT_NAMES, dhakaTravelDate, type TravelMode } from '../../../data/travelTax2026';
import { UiButton, UiInput, UiSelect } from '../../ui/Controls';
import { PaymentFormSection } from '../../ui/PaymentFormLayout';
import { translateTravel } from './helpers';

interface TravelTaxTripDetailsStepProps {
  language: 'en' | 'bn';
  embedded: boolean;
  mode: TravelMode;
  port: string;
  waterPort: string;
  destination: string;
  travelDate: string;
  passengerCount: number;
  onModeChange: (nextMode: TravelMode) => void;
  onPortChange: (value: string) => void;
  onWaterPortChange: (value: string) => void;
  onDestinationChange: (value: string) => void;
  onTravelDateChange: (value: string) => void;
  onEditPassengers: () => void;
}

const ROUTE_OPTIONS: { value: TravelMode; en: string; bn: string }[] = [
  { value: 'LAND', en: 'By land', bn: 'স্থলপথে' },
  { value: 'WATER', en: 'By water', bn: 'নৌপথে' },
];

export const TravelTaxTripDetailsStep: React.FC<TravelTaxTripDetailsStepProps> = ({
  language,
  embedded,
  mode,
  port,
  waterPort,
  destination,
  travelDate,
  passengerCount,
  onModeChange,
  onPortChange,
  onWaterPortChange,
  onDestinationChange,
  onTravelDateChange,
  onEditPassengers,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);

  return (
    <section className="travel-flow__panel" aria-label={tr('Travel details', 'ভ্রমণের তথ্য')}>
      <PaymentFormSection number={2} title={tr('Travel details', 'ভ্রমণের তথ্য')} hideHeading={embedded}>
        <div className="travel-flow__field-group" id="travel-mode-section">
          <p className="travel-flow__field-title">{tr('Travel mode', 'যাতায়াতের মাধ্যম')} *</p>
          <fieldset id="travel-tax-route-results" className="travel-flow__routes">
            <legend className="sr-only">{tr('Travel mode', 'যাতায়াতের মাধ্যম')}</legend>
            {ROUTE_OPTIONS.map(item => {
              const index = item.value === 'LAND' ? 0 : 1;
              return (
                <label
                  key={item.value}
                  htmlFor={'travel-tax-route-' + index}
                  className={'travel-flow__route' + (mode === item.value ? ' travel-flow__route--selected' : '')}
                >
                  <span className="travel-flow__route-copy">
                    <strong>{bn ? item.bn : item.en}</strong>
                  </span>
                  <input
                    id={'travel-tax-route-' + index}
                    name="travel-tax-route"
                    type="radio"
                    checked={mode === item.value}
                    onChange={() => onModeChange(item.value)}
                  />
                </label>
              );
            })}
          </fieldset>
        </div>
        <div className="travel-flow__fields travel-flow__field-group">
          {mode === 'LAND' ? (
            <div key="land" className="travel-flow__field travel-flow__mode-field">
              <label htmlFor="travel-port">{tr('Departure land port', 'স্থলবন্দর')} *</label>
              <UiSelect
                id="travel-port"
                value={port}
                onChange={e => onPortChange(e.target.value)}
              >
                <option value="">{tr('Select departure port', 'বন্দর নির্বাচন করুন')}</option>
                {LAND_PORT_NAMES.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </UiSelect>
              <p className="travel-flow__field-hint">
                {tr(
                  'Historical reference ports; current operation must be confirmed.',
                  'ঐতিহাসিক বন্দরের তালিকা; বর্তমান কার্যক্রম যাচাই প্রয়োজন।',
                )}
              </p>
            </div>
          ) : (
            <div key="water" className="travel-flow__field travel-flow__mode-field">
              <label htmlFor="travel-water-port">{tr('Departure water port', 'নৌবন্দর')} *</label>
              <UiInput
                id="travel-water-port"
                value={waterPort}
                onChange={e => onWaterPortChange(e.target.value)}
                placeholder={tr('Enter water port', 'নৌবন্দর লিখুন')}
                list="travel-water-port-options"
              />
              <datalist id="travel-water-port-options">
                <option value="Chattogram" />
                <option value="Mongla" />
                <option value="Payra" />
              </datalist>
              <p className="travel-flow__field-hint">
                {tr('Water-port catalogue pending approval.', 'নৌবন্দরের তালিকা অনুমোদনের অপেক্ষায়।')}
              </p>
            </div>
          )}
          <div className="travel-flow__field">
            <label htmlFor="travel-destination">{tr('Destination', 'গন্তব্য')} *</label>
            <UiInput
              id="travel-destination"
              list="travel-destinations"
              value={destination}
              onChange={e => onDestinationChange(e.target.value)}
              placeholder={tr('Select or enter destination', 'গন্তব্য নির্বাচন বা লিখুন')}
            />
            <datalist id="travel-destinations">
              <option value="India" />
              <option value="Nepal" />
              <option value="Bhutan" />
              <option value="Myanmar" />
            </datalist>
          </div>
          <div className="travel-flow__field travel-flow__field--full">
            <label htmlFor="travel-departure-date">{tr('Travel date', 'ভ্রমণের তারিখ')} *</label>
            <UiInput
              id="travel-departure-date"
              type="date"
              min={dhakaTravelDate()}
              value={travelDate}
              onChange={e => onTravelDateChange(e.target.value)}
            />
          </div>
        </div>
        <UiButton variant="outline" className="travel-flow__edit-travel" onClick={onEditPassengers}>
          <Pencil size={15} aria-hidden="true" />
          {tr('Edit passengers', 'যাত্রী সম্পাদনা')} ({passengerCount})
        </UiButton>
      </PaymentFormSection>
    </section>
  );
};

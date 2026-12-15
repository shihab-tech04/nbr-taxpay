import React from 'react';
import { TaxPayUnifiedTable } from '../../ui/TaxPayDataTable';
import { TravelCurrency } from '../../ui/TravelCurrency';
import {
  TRAVEL_TAX_YEAR,
  assessTravelPassenger,
  type TravelMode,
  type TravelPassenger,
} from '../../../data/travelTax2026';
import type { Language } from '../../../types/tax';
import { maskPassport, translateTravel } from './helpers';

interface TravelTaxReviewTablesProps {
  language: Language;
  mode: TravelMode;
  selectedPort: string;
  destination: string;
  travelDate: string;
  unitRate: number;
  passengers: TravelPassenger[];
}

export const TravelTaxReviewTables: React.FC<TravelTaxReviewTablesProps> = ({
  language,
  mode,
  selectedPort,
  destination,
  travelDate,
  unitRate,
  passengers,
}) => {
  const tr = (en: string, bn: string) => translateTravel(language, en, bn);

  return (
    <>
      <div className="unified-v3-review__table-wrap">
        <TaxPayUnifiedTable
          className="unified-v3-review__table unified-v3-review__table--kv travel-flow__review travel-flow__review--unified"
          aria-label={tr('Travel details', 'ভ্রমণের বিবরণ')}
        >
          <thead>
            <tr><th scope="col" colSpan={2}>{tr('Travel details', 'ভ্রমণের বিবরণ')}</th></tr>
          </thead>
          <tbody>
            <tr><th scope="row">{tr('Travel', 'ভ্রমণ')}</th><td>{mode === 'LAND' ? tr('By land', 'স্থলপথে') : tr('By water', 'নৌপথে')}</td></tr>
            <tr><th scope="row">{tr('Departure port', 'যাত্রা বন্দর')}</th><td>{selectedPort}</td></tr>
            <tr><th scope="row">{tr('Destination / date', 'গন্তব্য / তারিখ')}</th><td>{destination} / {travelDate}</td></tr>
            <tr><th scope="row">{tr('Tax Zone', 'কর অঞ্চল')}</th><td>{tr('Not available', 'পাওয়া যায়নি')}</td></tr>
            <tr><th scope="row">{tr('Tax Circle', 'কর সার্কেল')}</th><td>{tr('Not available', 'পাওয়া যায়নি')}</td></tr>
            <tr><th scope="row">{tr('Assessment year', 'করবর্ষ')}</th><td>{TRAVEL_TAX_YEAR}</td></tr>
          </tbody>
        </TaxPayUnifiedTable>
      </div>
      <div className="unified-v3-review__table-wrap travel-flow__table-wrap taxpay-table-viewport">
        <TaxPayUnifiedTable
          className="unified-v3-review__table travel-flow__passenger-table taxpay-unified-table"
          aria-label={tr('Passenger-wise travel tax amounts', 'যাত্রীভিত্তিক ভ্রমণ কর')}
        >
          <thead>
            <tr>
              <th scope="col">{tr('Passenger', 'যাত্রী')}</th>
              <th scope="col">{tr('Passport', 'পাসপোর্ট')}</th>
              <th scope="col">{tr('Age', 'বয়স')}</th>
              <th scope="col" className="text-right">{tr('Tax', 'কর')}</th>
            </tr>
          </thead>
          <tbody>
            {passengers.map(item => {
              const assessment = assessTravelPassenger(item, unitRate, travelDate);
              const rateNote = assessment
                ? assessment.ageBand === 'UNDER5'
                  ? tr('Exempt (≤5)', 'অব্যাহতিপ্রাপ্ত (≤৫)')
                  : assessment.ageBand === 'CHILD'
                    ? tr('Half rate (50%)', 'অর্ধেক হার (৫০%)')
                    : tr('Full rate', 'পূর্ণ হার')
                : null;
              return (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{maskPassport(item.passport)}</td>
                  <td>{assessment ? `${assessment.age} · ${rateNote}` : '—'}</td>
                  <td className="text-right tabular-nums"><TravelCurrency amount={assessment?.amount ?? 0} language={language} /></td>
                </tr>
              );
            })}
          </tbody>
        </TaxPayUnifiedTable>
      </div>
    </>
  );
};

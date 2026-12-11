import React from 'react';
import { CreditCard } from 'lucide-react';
import { assessTravelPassenger, type TravelMode, type TravelPassenger } from '../../../data/travelTax2026';
import type { ChallanReceipt } from '../../../types/tax';
import { TravelCurrency } from '../../ui/TravelCurrency';
import { formatTravelAgeExplanation, translateTravel } from './helpers';

export type TravelTaxAssessment = NonNullable<ReturnType<typeof assessTravelPassenger>>;

export type AssessedPassengerRow = {
  passenger: TravelPassenger;
  assessment: TravelTaxAssessment | null;
};

interface TravelTaxSummarySidebarProps {
  language: 'en' | 'bn';
  embedded: boolean;
  step: 0 | 1 | 2 | 3;
  mode: TravelMode;
  travelDate: string;
  passengers: TravelPassenger[];
  assessments: AssessedPassengerRow[];
  invalidPassengerIds: Set<string>;
  allCalculated: boolean;
  hasValidPartial: boolean;
  totalAmount: number;
  provisionalAmount: number;
  amountWords: string | null;
  createdReceipt: ChallanReceipt | null;
  primaryAction: React.ReactNode;
}

export const TravelTaxSummarySidebar: React.FC<TravelTaxSummarySidebarProps> = ({
  language,
  embedded,
  step,
  mode,
  travelDate,
  passengers,
  assessments,
  invalidPassengerIds,
  allCalculated,
  hasValidPartial,
  totalAmount,
  provisionalAmount,
  amountWords,
  createdReceipt,
  primaryAction,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);

  return (
    <aside className="travel-flow__summary" aria-label={tr('Payment calculation', 'পেমেন্টের হিসাব')}>
      <div className="travel-flow__summary-title">
        <CreditCard size={18} aria-hidden="true" />
        <h3>{tr('Payment calculation', 'পেমেন্টের হিসাব')}</h3>
      </div>
      <p className="travel-flow__summary-label">{tr('Calculated total', 'হিসাবকৃত মোট')}</p>
      <strong className="travel-flow__total travel-flow__total--with-words" data-testid="travel-payment-total">
        {allCalculated
          ? <TravelCurrency amount={totalAmount} language={language} />
          : hasValidPartial && travelDate
            ? <TravelCurrency amount={provisionalAmount} language={language} />
            : '—'}
      </strong>
      <p className="travel-flow__rate-caption">{tr('Preview rates', 'প্রিভিউ হার')}</p>
      <p className="travel-flow__amount-words" data-testid="travel-total-in-words">
        {allCalculated
          ? amountWords
          : hasValidPartial && travelDate
            ? tr('Provisional subtotal — not yet payable. Correct all passenger details.', 'অস্থায়ী উপমোট — এখনো পরিশোধযোগ্য নয়। সব যাত্রীর তথ্য সংশোধন করুন।')
            : tr('Complete passenger and travel details to calculate.', 'হিসাবের জন্য যাত্রী ও ভ্রমণের তথ্য পূরণ করুন।')}
      </p>
      <dl className="travel-flow__summary-list">
        <div><dt>{tr('Mode', 'মাধ্যম')}</dt><dd>{mode === 'LAND' ? tr('Land', 'স্থল') : tr('Water', 'নৌ')}</dd></div>
        <div><dt>{tr('Passengers', 'যাত্রী')}</dt><dd>{passengers.length}</dd></div>
        <div>
          <dt>{tr('Status', 'অবস্থা')}</dt>
          <dd>
            {createdReceipt
              ? tr('Sample record', 'নমুনা রেকর্ড')
              : allCalculated
                ? tr('Calculated for review', 'পর্যালোচনার জন্য হিসাব করা')
                : invalidPassengerIds.size > 0
                  ? tr('Passenger details need correction', 'যাত্রীর তথ্য সংশোধন প্রয়োজন')
                  : tr('Awaiting travel details', 'ভ্রমণের তথ্যের অপেক্ষায়')}
          </dd>
        </div>
      </dl>
      <div className="travel-flow__age-breakdown" role="status" aria-live="polite" tabIndex={embedded ? 0 : undefined}>
        {assessments.map(({ passenger, assessment }, index) => (
          <div key={passenger.id} className="travel-flow__age-row">
            <p>
              <strong>{passenger.name || tr('Passenger ', 'যাত্রী ') + (index + 1)}</strong>
              <strong>
                {assessment && !invalidPassengerIds.has(passenger.id)
                  ? <TravelCurrency amount={assessment.amount} language={language} />
                  : '—'}
              </strong>
            </p>
            <p>
              {assessment && !invalidPassengerIds.has(passenger.id)
                ? formatTravelAgeExplanation(language, assessment.age)
                : tr(
                    'Tax will calculate after passport and age information are available.',
                    'পাসপোর্ট ও বয়সের তথ্য পাওয়া গেলে কর হিসাব হবে।',
                  )}
            </p>
          </div>
        ))}
      </div>
      {!embedded && step !== 2 && primaryAction}
    </aside>
  );
};

interface TravelTaxMobileSummaryDetailsProps {
  language: 'en' | 'bn';
  step: 0 | 1 | 2 | 3;
  mode: TravelMode;
  travelDate: string;
  passengerCount: number;
  assessments: AssessedPassengerRow[];
  allCalculated: boolean;
  hasValidPartial: boolean;
  totalAmount: number;
  provisionalAmount: number;
  amountWords: string | null;
}

export const TravelTaxMobileSummaryDetails: React.FC<TravelTaxMobileSummaryDetailsProps> = ({
  language,
  step,
  mode,
  travelDate,
  passengerCount,
  assessments,
  allCalculated,
  hasValidPartial,
  totalAmount,
  provisionalAmount,
  amountWords,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);

  const ageBreakdownText = (() => {
    if (assessments.length > 2) {
      const counts = { ADULT: 0, CHILD: 0, UNDER5: 0, PENDING: 0 };
      assessments.forEach(({ assessment }) => {
        if (!assessment) counts.PENDING += 1;
        else counts[assessment.ageBand] += 1;
      });
      const parts: string[] = [];
      if (counts.ADULT > 0) parts.push(`${counts.ADULT} ${tr('Full rate', 'পূর্ণ হার')}`);
      if (counts.CHILD > 0) parts.push(`${counts.CHILD} ${tr('Half rate (50%)', 'অর্ধেক হার (৫০%)')}`);
      if (counts.UNDER5 > 0) parts.push(`${counts.UNDER5} ${tr('Exempt (≤5)', 'অব্যাহতিপ্রাপ্ত (≤৫)')}`);
      if (counts.PENDING > 0) parts.push(`${counts.PENDING} ${tr('Pending', 'অপেক্ষমাণ')}`);
      return parts.join(' · ');
    }
    return assessments.map(({ passenger, assessment }) => {
      const name = passenger.name || tr('Passenger', 'যাত্রী');
      if (!assessment) return `${name}: ${tr('Pending', 'অপেক্ষমাণ')}`;
      if (assessments.length === 1) return `${name}: ${formatTravelAgeExplanation(language, assessment.age)}`;
      const bandLabel = assessment.ageBand === 'UNDER5'
        ? tr('Exempt (≤5)', 'অব্যাহতিপ্রাপ্ত (≤৫)')
        : assessment.ageBand === 'CHILD'
          ? tr('Half rate (50%)', 'অর্ধেক হার (৫০%)')
          : tr('Full rate', 'পূর্ণ হার');
      return `${name} (${assessment.age} · ${bandLabel})`;
    }).join(' · ');
  })();

  return (
    <details key={step} className="travel-flow__mobile-summary" data-testid="mobile-payment-calculation">
      <summary>
        <p>{tr('Payment calculation', 'পেমেন্টের হিসাব')}</p>
        <strong>
          {allCalculated
            ? <TravelCurrency amount={totalAmount} language={language} />
            : hasValidPartial && travelDate
              ? <TravelCurrency amount={provisionalAmount} language={language} />
              : '—'}
        </strong>
      </summary>
      <dl>
        <div><dt>{tr('Passengers', 'যাত্রী')}</dt><dd>{passengerCount}</dd></div>
        <div><dt>{tr('Mode', 'মাধ্যম')}</dt><dd>{mode === 'LAND' ? tr('Land', 'স্থল') : tr('Water', 'নৌ')}</dd></div>
        <div><dt>{tr('Status', 'অবস্থা')}</dt><dd>{allCalculated ? tr('Ready for review', 'পর্যালোচনার জন্য প্রস্তুত') : tr('Incomplete', 'অসম্পূর্ণ')}</dd></div>
        <div><dt>{tr('Age-based calculation', 'বয়সভিত্তিক হিসাব')}</dt><dd>{ageBreakdownText}</dd></div>
        <div><dt>{tr('Total in words', 'কথায়')}</dt><dd data-testid="travel-mobile-total-in-words">{amountWords || '—'}</dd></div>
      </dl>
    </details>
  );
};

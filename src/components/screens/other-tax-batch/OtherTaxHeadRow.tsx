import { Plus, Trash2 } from 'lucide-react';
import { formatSourceHeadSection } from '../../../data/v11SourceHeads';
import { normalizeGuestAmountInput } from '../../../services/guestAmount';
import { paymentAmountSuggestionFor } from '../../../services/paymentAmountSuggestions';
import { RETURN_HEAD_ID } from '../../../services/taxWithReturnContract';
import type { Language } from '../../../types/tax';
import { PaymentHeadLawInfo } from '../../ui/PaymentHeadLawInfo';
import { SuggestedAmountInfo } from '../../ui/SuggestedAmountInfo';
import {
  OTHER_TAX_YEARS,
  type OtherTaxAllocation,
  type OtherTaxSourceHead,
} from './otherTaxCatalogueHelpers';

type PaymentAmountSuggestion = NonNullable<ReturnType<typeof paymentAmountSuggestionFor>>;

interface OtherTaxHeadRowProps {
  language: Language;
  head: OtherTaxSourceHead;
  blocked: boolean;
  headLines: OtherTaxAllocation[];
  error?: string;
  allowMixedReturn: boolean;
  focusRequest?: { lineId: string; requestId: number } | null;
  isIncomplete: (line: OtherTaxAllocation) => boolean;
  suggestedFor: (taxpayerId: string, headId: number, year: string) => PaymentAmountSuggestion | null;
  onToggleHead: (headId: number, checked: boolean) => void;
  onEditLine: (id: string, update: Partial<OtherTaxAllocation>) => void;
  onRemoveLine: (id: string) => void;
  onAddYear: (headId: number) => void;
  onFocusLine?: (lineId: string) => void;
}

export function OtherTaxHeadRow({
  language,
  head,
  blocked,
  headLines,
  error,
  allowMixedReturn,
  focusRequest,
  isIncomplete,
  suggestedFor,
  onToggleHead,
  onEditLine,
  onRemoveLine,
  onAddYear,
  onFocusLine,
}: OtherTaxHeadRowProps) {
  const bn = language === 'bn';
  const tx = (en: string, bangla: string) => (bn ? bangla : en);
  const invalid = Boolean(error && headLines.some(isIncomplete));
  const focused = headLines.some(line => line.id === focusRequest?.lineId);
  const availableYears = OTHER_TAX_YEARS.filter(
    year => !headLines.some(line => line.assessmentYear === year)
  );

  return (
    <li
      data-head-row={head.id}
      data-invalid={invalid ? 'true' : undefined}
      data-highlighted={focused ? 'true' : undefined}
      className={'relative ' + (invalid ? 'other-tax-row--invalid' : focused ? 'other-tax-row--focused' : 'bg-white')}
    >
      <label className={`flex gap-3 items-start px-3 py-3 pr-12 ${blocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#2c5ead]"
          checked={headLines.length > 0}
          disabled={blocked}
          data-testid={head.id === RETURN_HEAD_ID && allowMixedReturn ? 'unified-v5-return-checkbox' : undefined}
          onChange={event => onToggleHead(head.id, event.target.checked)}
          aria-label={tx('Select', 'নির্বাচন করুন') + ' ' + head.codeEn + ' — ' + head.en}
        />
        <span className="min-w-0 text-sm">
          <span className="block text-taxpay-dark">
            <strong className="font-mono-plex">{formatSourceHeadSection(head.codeEn, 'source-section')}</strong> —{' '}
            {bn ? head.bn || head.en : head.en}
          </span>
          {head.bn && (
            <span lang={bn ? 'en' : 'bn'} className="block text-xs text-slate-600 mt-1">
              {bn ? head.en : head.bn}
            </span>
          )}
          {blocked && (
            <span className="block text-base text-rose-700 mt-1">
              {head.id === 5
                ? tx(
                    'Historical section 19AAAAA was omitted in 2022; not available for new payments.',
                    'ঐতিহাসিক ধারা ১৯এএএএএ ২০২২ সালে বিলুপ্ত হয়েছে; নতুন পরিশোধের জন্য প্রযোজ্য নয়।'
                  )
                : tx('Unavailable pending verification', 'যাচাই না হওয়া পর্যন্ত নির্বাচন করা যাবে না')}
            </span>
          )}
        </span>
      </label>
      <PaymentHeadLawInfo
        headId={head.id}
        sourceCode={head.codeEn}
        headName={bn ? head.bn || head.en : head.en}
        language={language}
        className="absolute right-2 top-2"
      />
      {headLines.map(line => {
        const amountId = 'other-tax-amount-' + line.id;
        const lineInvalid = Boolean(error && isIncomplete(line));
        const suggestedAmount = suggestedFor(line.taxpayerId, head.id, line.assessmentYear);
        return (
          <div
            key={line.id}
            className="other-tax-year-allocation"
            data-testid="other-tax-line"
            data-head-id={head.id}
            data-line-id={line.id}
            data-invalid={lineInvalid ? 'true' : undefined}
            data-focused={focusRequest?.lineId === line.id ? 'true' : undefined}
          >
            <div className="other-tax-year-allocation__fields">
              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor={`other-tax-year-${line.id}`}>
                  {tx('Assessment year', 'করবর্ষ')} *
                </label>
                <select
                  id={`other-tax-year-${line.id}`}
                  value={line.assessmentYear}
                  onFocus={() => onFocusLine?.(line.id)}
                  onChange={event => onEditLine(line.id, { assessmentYear: event.target.value })}
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                >
                  <option value="" disabled>
                    {tx('Select assessment year', 'করবর্ষ নির্বাচন করুন')}
                  </option>
                  {OTHER_TAX_YEARS.filter(
                    year =>
                      year === line.assessmentYear ||
                      !headLines.some(other => other.id !== line.id && other.assessmentYear === year)
                  ).map(year => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1 flex items-center gap-1">
                  <label className="text-xs font-semibold" htmlFor={amountId}>
                    {tx('Payment amount (৳)', 'পরিশোধের পরিমাণ (৳)')} *
                  </label>
                  {suggestedAmount && line.amount === suggestedAmount.amount && (
                    <SuggestedAmountInfo suggestion={suggestedAmount} language={language} controlId={amountId} />
                  )}
                </div>
                <input
                  id={amountId}
                  type="text"
                  inputMode="decimal"
                  data-testid={head.id === RETURN_HEAD_ID && allowMixedReturn ? 'unified-v5-return-amount' : undefined}
                  onFocus={() => onFocusLine?.(line.id)}
                  pattern="[0-9]+([.][0-9]{1,2})?"
                  required
                  aria-invalid={lineInvalid || undefined}
                  aria-describedby={lineInvalid ? amountId + '-error' : undefined}
                  value={line.amount}
                  onChange={event => {
                    const next = normalizeGuestAmountInput(event.target.value);
                    if (next !== null) onEditLine(line.id, { amount: next });
                  }}
                  placeholder="0.00"
                  maxLength={17}
                  className={
                    lineInvalid
                      ? 'min-h-11 w-full rounded-lg border border-rose-600 bg-white px-3 font-mono-plex text-sm'
                      : 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono-plex text-sm'
                  }
                />
                {lineInvalid && (
                  <p id={amountId + '-error'} className="payment-form-field-error">
                    {tx(
                      'Enter a positive amount using digits (up to 2 decimal places).',
                      'সংখ্যা দিয়ে শূন্যের বেশি পরিমাণ লিখুন (সর্বোচ্চ ২ দশমিক স্থান)।'
                    )}
                  </p>
                )}
              </div>
              {headLines.length > 1 && (
                <button
                  type="button"
                  className="other-tax-year-remove"
                  onClick={() => onRemoveLine(line.id)}
                  aria-label={tx('Remove assessment year', 'করবর্ষ মুছুন') + ': ' + line.assessmentYear}
                  title={tx('Remove assessment year', 'করবর্ষ মুছুন')}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        );
      })}
      {head.id !== RETURN_HEAD_ID && headLines.length > 0 && availableYears.length > 0 && (
        <button type="button" className="other-tax-add-year" onClick={() => onAddYear(head.id)}>
          <Plus size={16} aria-hidden="true" /> {tx('Add another assessment year', 'আরেকটি করবর্ষ যোগ করুন')}
        </button>
      )}
    </li>
  );
}

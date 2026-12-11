import React from 'react';
import { ArrowLeft, ArrowRight, Lock, Search } from 'lucide-react';
import { BLOCKED_HEAD_IDS, CATEGORY_LABELS } from '../../../data/paymentHeads';
import { formatSourceHeadSection } from '../../../data/v11SourceHeads';
import { V11_PAYMENT_OPTIONS } from '../../../data/v11PaymentOptions';
import { normalizeGuestAmountInput } from '../../../services/guestAmount';
import { RETURN_YEARS } from '../../../services/taxWithReturnContract';
import type { V11GuestNotice } from '../../../services/v11GuestInput';
import type { PaymentCategory } from '../../../types/tax';
import { PaymentFormSection } from '../../ui/PaymentFormLayout';
import { PaymentHeadLawInfo } from '../../ui/PaymentHeadLawInfo';
import { PaymentRadioCard } from '../../ui/PaymentRadioCard';
import { SuggestedAmountInfo } from '../../ui/SuggestedAmountInfo';
import type { SuggestedPaymentAmount } from '../../../services/paymentAmountSuggestions';
import { ERROR_ID, INCOME_TAX_TYPES, governmentAccountingCode, type GuestErrorField } from './constants';
import { formatPreviewHeadLabel } from './helpers';

interface GuestPaymentHeadAndAmountStepProps {
  language: 'en' | 'bn';
  embedded: boolean;
  unifiedFlow: boolean;
  isWithholdingMode: boolean;
  category: PaymentCategory;
  categoryLabel: string;
  showIncomeTaxTypeSelector: boolean;
  incomeTaxType: 'NON_COMPANY' | 'COMPANY' | null;
  verifiedReference: V11GuestNotice | null;
  categoryHeads: (typeof V11_PAYMENT_OPTIONS)[number][];
  availableHeads: (typeof V11_PAYMENT_OPTIONS)[number][];
  selectedHeadIds: number[];
  selectedHeads: (typeof V11_PAYMENT_OPTIONS)[number][];
  headSearchDraft: string;
  assessmentYear: string;
  amountRowColumns: number[];
  suggestedAmount: SuggestedPaymentAmount | null;
  errorHeadId: number | null;
  unifiedServiceChoice: React.ReactNode;
  remarksControl: React.ReactNode;
  inlinePaymentCalculation: React.ReactNode;
  standaloneDraftAction: React.ReactNode;
  searchHeadPlaceholder: string;
  blockedLabel: string;
  noteLabel: string;
  backLabel: string;
  continueReviewLabel: string;
  assessmentYearLabel: string;
  amountRawForHead: (headId: number) => string;
  isFieldInvalid: (field: GuestErrorField) => boolean;
  errorDescription: (field: GuestErrorField, hintId?: string) => string | undefined;
  fieldError: (field: GuestErrorField) => React.ReactNode;
  onSelectIncomeTaxType: (type: 'NON_COMPANY' | 'COMPANY') => void;
  onSelectCategory: (next: PaymentCategory) => void;
  onHeadSearchDraftChange: (value: string) => void;
  onApplyHeadSearch: () => void;
  onToggleHeadId: (headId: number) => void;
  onAssessmentYearChange: (year: string) => void;
  onAmountInputChange: (headId: number, value: string) => void;
  onBackToStep1: () => void;
  onContinueStep2: () => void;
}

export const GuestPaymentHeadAndAmountStep: React.FC<GuestPaymentHeadAndAmountStepProps> = ({
  language,
  embedded,
  unifiedFlow,
  isWithholdingMode,
  category,
  categoryLabel,
  showIncomeTaxTypeSelector,
  incomeTaxType,
  verifiedReference,
  categoryHeads,
  availableHeads,
  selectedHeadIds,
  selectedHeads,
  headSearchDraft,
  assessmentYear,
  amountRowColumns,
  suggestedAmount,
  errorHeadId,
  unifiedServiceChoice,
  remarksControl,
  inlinePaymentCalculation,
  standaloneDraftAction,
  searchHeadPlaceholder,
  blockedLabel,
  noteLabel,
  backLabel,
  continueReviewLabel,
  assessmentYearLabel,
  amountRawForHead,
  isFieldInvalid,
  errorDescription,
  fieldError,
  onSelectIncomeTaxType,
  onSelectCategory,
  onHeadSearchDraftChange,
  onApplyHeadSearch,
  onToggleHeadId,
  onAssessmentYearChange,
  onAmountInputChange,
  onBackToStep1,
  onContinueStep2,
}) => {
  return (
    <div className={`payment-form-layout${embedded ? ' payment-flow-embedded__payment' : ''}`}>
      <div className="payment-form-layout__sections">
        {unifiedFlow && unifiedServiceChoice}
        <PaymentFormSection
          number={3}
          staticView={embedded}
          title={language === 'bn' ? 'পরিশোধের উদ্দেশ্য' : 'Payment purpose'}
          description={embedded && category === 'TAX_WITH_RETURN'
            ? (language === 'bn' ? 'আয়করের ধরন নির্বাচন করুন' : 'Choose the income tax type')
            : (language === 'bn' ? 'করদাতার ধরন ও প্রযোজ্য পেমেন্ট খাত নির্বাচন করুন' : 'Choose the taxpayer type and applicable payment head')}
        >
          {verifiedReference && (
            <p className="text-sm text-slate-600" role="status">
              {language === 'bn'
                ? `NBR রেফারেন্স ${verifiedReference.reference} থেকে করবর্ষ ও পরিমাণ পূরণ করা হয়েছে।`
                : `Assessment year and amount filled from NBR reference ${verifiedReference.reference}.`}
            </p>
          )}
          {showIncomeTaxTypeSelector && (
            <fieldset className="payment-form-radio-fieldset">
              <legend className="payment-form-subheading">{language === 'bn' ? 'আয়করের ধরন' : 'Income tax type'} *</legend>
              <div className="payment-radio-card-grid">
                {INCOME_TAX_TYPES.map(type => (
                  <PaymentRadioCard
                    key={type.id}
                    id={`guest-income-type-${type.id}`}
                    name="guest-income-type"
                    value={type.id}
                    checked={incomeTaxType === type.id}
                    onChange={() => onSelectIncomeTaxType(type.id)}
                    title={language === 'bn' ? type.shortBn : type.shortEn}
                    description={type.codes}
                    invalid={isFieldInvalid('incomeTaxType')}
                    errorId={`${ERROR_ID}-incomeTaxType`}
                  />
                ))}
              </div>
              {incomeTaxType && (
                <p className="payment-form-accounting-code">
                  {language === 'bn' ? 'সরকারি হিসাব কোড' : 'Government accounting code'}:{' '}
                  <strong>{governmentAccountingCode(category, incomeTaxType)}</strong>
                </p>
              )}
              {fieldError('incomeTaxType')}
            </fieldset>
          )}

          {!embedded && (
            <div>
              <label htmlFor="guest-category" className="block text-sm font-semibold text-slate-700 mb-1">
                {categoryLabel}
              </label>
              <select
                id="guest-category"
                data-payment-service={category}
                disabled={isWithholdingMode}
                value={category}
                onChange={e => onSelectCategory(e.target.value as PaymentCategory)}
                className="taxpay-service-select min-h-11 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-taxpay-primary font-medium"
              >
                {Object.entries(CATEGORY_LABELS).map(([catKey, label]) => (
                  <option key={catKey} value={catKey}>
                    {language === 'bn' ? label.bn : label.en}
                  </option>
                ))}
              </select>
            </div>
          )}

          {categoryHeads.length === 1 ? null : (
            <fieldset
              className="payment-head-fieldset grid grid-cols-1 gap-2"
              aria-invalid={isFieldInvalid('headId') || undefined}
              aria-describedby={errorDescription('headId')}
            >
              <legend className="block text-sm font-semibold text-slate-700 self-center">
                {language === 'bn' ? 'পেমেন্ট খাত' : 'Payment head'}
              </legend>
              <form
                className="payment-head-search"
                role="search"
                onSubmit={event => { event.preventDefault(); onApplyHeadSearch(); }}
              >
                <label htmlFor="guest-head-search" className="sr-only">{searchHeadPlaceholder}</label>
                <input
                  id="guest-head-search"
                  type="search"
                  placeholder={searchHeadPlaceholder}
                  value={headSearchDraft}
                  onChange={event => onHeadSearchDraftChange(event.target.value)}
                  className="min-h-11 px-3 py-2 text-sm rounded-lg border border-slate-300 w-full"
                />
                <button type="submit" className="payment-head-search__button">
                  <Search size={16} aria-hidden="true" />
                  {language === 'bn' ? 'খুঁজুন' : 'Search'}
                </button>
              </form>

              <div
                role="group"
                aria-label={language === 'bn' ? 'পেমেন্ট খাত (একাধিক বাছাই করা যায়)' : 'Payment heads (select multiple)'}
                aria-describedby={errorDescription('headId')}
                className="payment-head-options col-span-full max-h-60 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/50"
              >
                {availableHeads.length === 0 && (
                  <p className="p-4 text-sm text-slate-600">
                    {language === 'bn' ? 'কোনো মিল থাকা পেমেন্ট খাত পাওয়া যায়নি।' : 'No matching payment heads. Try another search.'}
                  </p>
                )}
                {availableHeads.map(head => {
                  const isBlocked = head.status !== 'ACTIVE' || BLOCKED_HEAD_IDS.includes(head.id);
                  const isSelected = selectedHeadIds.includes(head.id);
                  return (
                    <label
                      key={head.id}
                      htmlFor={`guest-head-${head.id}`}
                      className={`payment-head-option min-h-11 border-l-4 p-3 text-sm flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50 border-taxpay-primary'
                          : isBlocked
                            ? 'border-transparent bg-rose-50/60 opacity-70 cursor-not-allowed'
                            : 'border-transparent hover:bg-white'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-plex font-bold text-taxpay-dark">
                            {formatSourceHeadSection(head.economicCode, 'source-section')}
                          </span>
                          <span className="font-semibold text-slate-800" lang={language === 'bn' ? 'bn' : 'en'}>
                            {language === 'bn' ? head.nameBn : head.nameEn}
                          </span>
                          {isBlocked && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded border border-rose-300">
                              <Lock className="w-3 h-3" />
                              {blockedLabel}
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] text-slate-500 ${language === 'bn' ? '' : 'font-bengali'}`} lang={language === 'bn' ? 'en' : 'bn'}>
                          {language === 'bn' ? head.nameEn : head.nameBn}
                        </div>
                        {head.rateNote && (
                          <div className="text-[11px] text-emerald-800 font-medium">
                            {noteLabel}: <span lang="en">{head.rateNote}</span>
                          </div>
                        )}
                        {head.blockedReason && (
                          <div lang="en" className="text-[11px] text-rose-700 font-medium">
                            {head.blockedReason}
                          </div>
                        )}
                      </div>
                      <input
                        id={`guest-head-${head.id}`}
                        type="checkbox"
                        name="guest-payment-head"
                        value={head.id}
                        checked={isSelected}
                        disabled={isBlocked}
                        onChange={() => !isBlocked && onToggleHeadId(head.id)}
                        aria-invalid={isFieldInvalid('headId') || undefined}
                        aria-describedby={errorDescription('headId')}
                        className="payment-head-option__radio mt-1 shrink-0 accent-blue-700"
                      />
                    </label>
                  );
                })}
              </div>
              <p className="payment-head-selected" role="status">
                {language === 'bn'
                  ? `নির্বাচিত খাত: ${selectedHeads.length}`
                  : `${selectedHeads.length} payment head${selectedHeads.length === 1 ? '' : 's'} selected`}
              </p>
            </fieldset>
          )}
          {fieldError('headId')}
        </PaymentFormSection>

        <PaymentFormSection
          number={4}
          staticView={embedded}
          title={language === 'bn' ? 'পরিশোধের পরিমাণ' : 'Payment amount'}
          description={category === 'TAX_WITH_RETURN'
            ? language === 'bn'
              ? 'রিটার্ন অনুযায়ী পরিশোধের পরিমাণ লিখুন। প্রযোজ্য ধারা আইনি তথ্যে দেখুন।'
              : 'Enter the amount from your return. See the legal information for the applicable sections.'
            : language === 'bn'
              ? 'পরিশোধের পরিমাণ লিখুন'
              : 'Enter the amount shown on your return, notice or order'}
        >
          <div className="payment-amount-fields payment-amount-fields--simple">
            <div>
              <label htmlFor="guest-assessment-year" className="block text-slate-600 font-medium mb-1">
                {assessmentYearLabel} *
              </label>
              <select
                id="guest-assessment-year"
                required
                disabled={!!verifiedReference}
                value={assessmentYear}
                aria-invalid={isFieldInvalid('assessmentYear') || undefined}
                aria-describedby={errorDescription('assessmentYear')}
                onChange={event => onAssessmentYearChange(event.target.value)}
                className="min-h-11 w-full px-3 py-2 rounded border border-slate-300"
              >
                <option value="" disabled>{language === 'bn' ? 'করবর্ষ নির্বাচন করুন' : 'Select assessment year'}</option>
                {[...RETURN_YEARS].reverse().map(year => <option value={year} key={year}>{year}</option>)}
              </select>
              {fieldError('assessmentYear')}
            </div>
          </div>
          <div className="payment-head-amount-grid">
            {selectedHeads.map((head, index) => (
              <div
                className={`payment-head-amount${selectedHeads.length > 1 ? ' payment-head-amount--multi' : ''}`}
                data-columns={amountRowColumns[index]}
                key={head.id}
              >
                <div className="payment-head-amount__control">
                  <div className="mb-1 flex items-center gap-1">
                    <label htmlFor={index === 0 ? 'guest-tax-amount' : `guest-tax-amount-${head.id}`} className="text-slate-600 font-medium">
                      {language === 'bn' ? 'পরিশোধের পরিমাণ (৳)' : 'Payment amount (৳)'} *
                    </label>
                    <PaymentHeadLawInfo
                      language={language}
                      headId={head.id}
                      sourceCode={head.economicCode}
                      headName={language === 'bn' ? head.nameBn : head.nameEn}
                    />
                    {suggestedAmount && amountRawForHead(head.id) === suggestedAmount.amount && (
                      <SuggestedAmountInfo suggestion={suggestedAmount} language={language} controlId={`guest-tax-amount-${head.id}`} />
                    )}
                  </div>
                  <input
                    id={index === 0 ? 'guest-tax-amount' : `guest-tax-amount-${head.id}`}
                    type="text"
                    inputMode="decimal"
                    required
                    readOnly={!!verifiedReference}
                    autoComplete="off"
                    maxLength={17}
                    placeholder="0.00"
                    aria-invalid={(isFieldInvalid('taxAmount') && errorHeadId === head.id) || undefined}
                    aria-describedby={isFieldInvalid('taxAmount') && errorHeadId === head.id ? `${ERROR_ID}-taxAmount` : undefined}
                    value={amountRawForHead(head.id)}
                    onChange={event => {
                      const next = normalizeGuestAmountInput(event.target.value);
                      if (next !== null) onAmountInputChange(head.id, next);
                    }}
                    className="min-h-11 w-full px-3 py-2 rounded border border-slate-300 font-mono-plex"
                  />
                  {isFieldInvalid('taxAmount') && errorHeadId === head.id && fieldError('taxAmount')}
                </div>
                {selectedHeads.length > 1 && <p className="payment-head-amount__label">{formatPreviewHeadLabel(head, language)}</p>}
              </div>
            ))}
          </div>
          {isFieldInvalid('taxAmount') && errorHeadId === null && fieldError('taxAmount')}
        </PaymentFormSection>

        {!unifiedFlow && remarksControl}

        {!embedded && (
          <div className="flex flex-wrap justify-between gap-2 pt-3">
            <button
              onClick={onBackToStep1}
              className="min-h-11 px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </button>
            {standaloneDraftAction}
            <button
              onClick={onContinueStep2}
              className="min-h-11 px-5 py-2.5 bg-taxpay-primary hover:bg-taxpay-dark text-white font-bold rounded-lg text-sm sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <span>{continueReviewLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
      {inlinePaymentCalculation}
    </div>
  );
};

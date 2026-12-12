import React from 'react';
import { DEMO_USERS, type DemoUserId } from '../../../data/demoUsers';
import { PAY_AGAIN_YEAR_OPTIONS } from '../../../services/payAgain';
import {
  simulationCategories,
  simulationCategoryLabels,
  simulationUsers,
  type SimulationCategory,
  type SimulationUser,
} from '../../../services/simulatedPaymentsApi';
import type { Language } from '../../../types/tax';
import { PaymentFormSection, PaymentLiveSummary } from '../../ui/PaymentFormLayout';

export type EditableActivityLine = {
  beneficiary: SimulationUser;
  category: SimulationCategory;
  assessmentYear: string;
  amount: string;
};

interface PaymentActivityWizardProps {
  language: Language;
  id: SimulationUser;
  previewMode: boolean;
  permittedBeneficiaries: SimulationUser[];
  paymentStage: 0 | 1 | 2 | 3;
  parentCategory: SimulationCategory;
  lines: EditableActivityLine[];
  saving: boolean;
  submitMessage: string;
  completedReference: string;
  payAgainSource: string | null;
  isDefinedDemoUser: (user: SimulationUser) => user is DemoUserId;
  onChooseCategory: (category: SimulationCategory) => void;
  onSetPaymentStage: (stage: 0 | 1 | 2 | 3) => void;
  onModifyLine: (index: number, field: keyof EditableActivityLine, value: string) => void;
  onAddLine: () => void;
  onRemoveLine: (index: number) => void;
  onSubmit: (e: React.FormEvent) => void;
  onResetAfterSuccess: () => void;
}

export function PaymentActivityWizard({
  language,
  id,
  previewMode,
  permittedBeneficiaries,
  paymentStage,
  parentCategory,
  lines,
  saving,
  submitMessage,
  completedReference,
  payAgainSource,
  isDefinedDemoUser,
  onChooseCategory,
  onSetPaymentStage,
  onModifyLine,
  onAddLine,
  onRemoveLine,
  onSubmit,
  onResetAfterSuccess,
}: PaymentActivityWizardProps) {
  const bn = language === 'bn';
  const txt = (en: string, bengali: string) => (bn ? bengali : en);

  return (
    <section className="rounded-xl border border-taxpay-border bg-white p-4 sm:p-6" aria-label={txt('New payment', 'নতুন পেমেন্ট')}>
      <ol aria-label={txt('Payment steps', 'পেমেন্টের ধাপ')} className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          txt('Category', 'শ্রেণি'),
          txt('Information', 'তথ্য'),
          txt('Payment and review', 'পেমেন্ট ও পর্যালোচনা'),
          txt('Result', 'ফলাফল'),
        ].map((name, index) => {
          const status = paymentStage > index ? 'complete' : paymentStage === index ? 'current' : 'upcoming';
          return (
            <li
              key={name}
              data-progress-status={status}
              aria-current={status === 'current' ? 'step' : undefined}
              className={`rounded-lg border px-3 py-3 text-sm font-semibold ${
                status === 'current'
                  ? 'border-taxpay-primary bg-taxpay-primary text-white'
                  : status === 'complete'
                    ? 'border-taxpay-primary bg-taxpay-light text-taxpay-dark'
                    : 'border-taxpay-border bg-slate-50 text-taxpay-muted'
              }`}
            >
              {index + 1}. {name}
            </li>
          );
        })}
      </ol>

      {paymentStage === 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-taxpay-text">{txt('Choose payment category', 'পেমেন্টের শ্রেণি নির্বাচন করুন')}</h2>
          <p className="text-sm text-taxpay-muted">
            {txt('Select the main category before entering payment details.', 'পেমেন্টের বিস্তারিত দেওয়ার আগে মূল শ্রেণি নির্বাচন করুন।')}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {simulationCategories.map(category => (
              <button
                key={category}
                type="button"
                data-payment-service={category}
                onClick={() => onChooseCategory(category)}
                className="taxpay-payment-category-option min-h-20 rounded-xl border border-taxpay-border p-4 text-left font-semibold text-taxpay-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary"
              >
                <span className="block">{simulationCategoryLabels[category][bn ? 'bn' : 'en']}</span>
                <span className="mt-2 block text-sm font-normal text-taxpay-muted">
                  {txt('View category information →', 'শ্রেণির তথ্য দেখুন →')}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {paymentStage === 1 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-taxpay-text">{txt('Information before payment', 'পেমেন্টের আগে প্রয়োজনীয় তথ্য')}</h2>
          <p className="font-semibold taxpay-service-value" data-payment-service={parentCategory}>
            {simulationCategoryLabels[parentCategory][bn ? 'bn' : 'en']}
          </p>
          <p className="text-sm text-taxpay-muted">
            {txt(
              'Enter the beneficiary, assessment year, payment category and amount. You can add multiple allocations to the same record.',
              'সুবিধাভোগী, করবর্ষ, পেমেন্টের শ্রেণি ও পরিমাণ দিন। একই রেকর্ডে একাধিক বরাদ্দ যোগ করা যায়।'
            )}
          </p>
          <div className="flex flex-wrap justify-between gap-3">
            <button type="button" onClick={() => onSetPaymentStage(0)} className="min-h-11 rounded-lg border border-taxpay-border px-5 font-semibold">
              {txt('Back', 'পূর্ববর্তী')}
            </button>
            <button type="button" onClick={() => onSetPaymentStage(2)} className="min-h-11 rounded-lg bg-taxpay-primary px-5 font-semibold text-white">
              {txt('Make payment →', 'পেমেন্ট করুন →')}
            </button>
          </div>
        </div>
      )}

      {paymentStage === 3 && (
        <div className="space-y-4" role="status">
          <h2 className="text-xl font-bold text-taxpay-text">{txt('Payment record saved', 'পেমেন্ট রেকর্ড সংরক্ষিত')}</h2>
          <p className="text-sm text-taxpay-muted">
            {txt('Your reference is ready. You can find this entry in transaction history.', 'রেফারেন্স প্রস্তুত। লেনদেনের ইতিহাসেও এই রেকর্ড পাওয়া যাবে।')}
          </p>
          {submitMessage && (
            <p className="rounded-lg border border-taxpay-border bg-taxpay-surface-subtle px-3 py-2 text-sm text-taxpay-text" aria-live="polite">
              {submitMessage}
            </p>
          )}
          <p className="rounded-lg border border-taxpay-border p-4 font-mono text-sm break-all">{completedReference}</p>
          <button type="button" onClick={onResetAfterSuccess} className="min-h-11 rounded-lg bg-taxpay-primary px-5 font-semibold text-white">
            {txt('Make another payment', 'আরও একটি পেমেন্ট করুন')}
          </button>
        </div>
      )}

      {paymentStage === 2 && (
        <>
          <h2 className="text-lg font-bold text-taxpay-text">{txt('Create a combined payment', 'একাধিক বরাদ্দের পেমেন্ট তৈরি করুন')}</h2>
          <p className="mt-1 text-sm text-taxpay-muted">
            {txt(
              'Combine your own and other beneficiaries, categories and years in one atomic transaction.',
              'একটি লেনদেনে নিজের ও অন্যের, একাধিক খাত ও একাধিক করবর্ষের বরাদ্দ রাখুন।'
            )}
          </p>
          {payAgainSource && (
            <p role="status" data-testid="pay-again-copy-status" className="mb-3 rounded-lg border border-taxpay-border bg-taxpay-light p-3 text-sm text-taxpay-dark">
              {txt('Copied from', 'কপি করা হয়েছে')} <strong className="break-all">{payAgainSource}</strong>.{' '}
              {txt('Original payment unchanged. Review each amount and assessment year.', 'আগের পেমেন্ট অপরিবর্তিত। প্রতিটি পরিমাণ ও করবর্ষ যাচাই করুন।')}
              {lines.some(l => !l.assessmentYear) && (
                <span className="mt-1 block font-medium">
                  {txt(
                    lines.filter(l => !l.assessmentYear).length + ' assessment years require selection.',
                    lines.filter(l => !l.assessmentYear).length + 'টি করবর্ষ আলাদাভাবে নির্বাচন করতে হবে।'
                  )}
                </span>
              )}
            </p>
          )}
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            <button type="button" onClick={() => onSetPaymentStage(1)} className="min-h-11 rounded-lg border border-taxpay-border px-4 text-sm font-semibold">
              {txt('← Category information', '← শ্রেণির তথ্য')}
            </button>
            <div className="payment-form-layout">
              <div className="payment-form-layout__sections">
                <PaymentFormSection
                  number={1}
                  title={txt('Taxpayer & allocation details', 'করদাতা ও বরাদ্দের তথ্য')}
                  description={txt('Beneficiary, payment head and assessment year', 'সুবিধাভোগী, করের খাত ও করবর্ষ')}
                >
                  {lines.map((line, index) => (
                    <fieldset key={index} className="rounded-lg border border-taxpay-border p-3 sm:p-4">
                      <legend className="px-2 text-sm font-semibold text-taxpay-text">
                        {txt('Allocation', 'বরাদ্দ')} {index + 1}
                      </legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-sm font-semibold text-taxpay-text">
                          {txt('Pay for', 'যার জন্য পেমেন্ট')}
                          <select
                            className="mt-1 min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3"
                            value={line.beneficiary}
                            onChange={e => onModifyLine(index, 'beneficiary', e.target.value)}
                          >
                            {simulationUsers
                              .filter(u => !previewMode || u === id || permittedBeneficiaries.includes(u))
                              .map(u => (
                                <option key={u} value={u}>
                                  {u}
                                  {u === id ? txt(' (self)', ' (নিজের)') : isDefinedDemoUser(u) ? ` · TIN ${DEMO_USERS[u].tin}` : ''}
                                </option>
                              ))}
                          </select>
                        </label>
                        {previewMode && (
                          <p className="text-sm text-slate-600 sm:col-span-2">
                            {txt(
                              'Other taxpayers appear after four-digit authorization is complete.',
                              'চার সংখ্যার কোড দিয়ে অনুমোদন সম্পন্ন হলে অন্য করদাতা তালিকায় আসবেন।'
                            )}
                          </p>
                        )}
                        <label className="block text-sm font-semibold text-taxpay-text">
                          {txt('Payment category', 'পেমেন্টের খাত')}
                          <select
                            className="taxpay-service-select mt-1 min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3"
                            data-payment-service={line.category}
                            value={line.category}
                            onChange={e => onModifyLine(index, 'category', e.target.value)}
                          >
                            {simulationCategories.map(c => (
                              <option value={c} key={c}>
                                {c.replace(/_/g, ' ')}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-sm font-semibold text-taxpay-text">
                          {txt('Assessment year', 'করবর্ষ')}
                          <select
                            className="mt-1 min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3"
                            value={line.assessmentYear}
                            onChange={e => onModifyLine(index, 'assessmentYear', e.target.value)}
                          >
                            <option value="" disabled>
                              {txt('Select assessment year', 'করবর্ষ নির্বাচন করুন')}
                            </option>
                            {PAY_AGAIN_YEAR_OPTIONS.map(y => (
                              <option key={y} value={y}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-sm font-semibold text-taxpay-text">
                          {txt('Amount (৳)', 'টাকার পরিমাণ (৳)')}
                          <input
                            required
                            inputMode="decimal"
                            autoComplete="off"
                            className="mt-1 min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3"
                            value={line.amount}
                            onChange={e => onModifyLine(index, 'amount', e.target.value)}
                            placeholder="100.00"
                          />
                        </label>
                      </div>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveLine(index)}
                          className="mt-3 min-h-11 rounded-lg border border-taxpay-border px-3 text-sm font-semibold"
                        >
                          {txt('Remove allocation', 'বরাদ্দ বাদ দিন')}
                        </button>
                      )}
                    </fieldset>
                  ))}
                </PaymentFormSection>
                <PaymentFormSection
                  number={2}
                  title={txt('Review the calculated amount', 'হিসাবকৃত পরিমাণ যাচাই করুন')}
                  description={txt('You can add more allocations', 'আরও বরাদ্দ যোগ করতে পারেন')}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={lines.length >= 20 || saving || lines.some(line => line.category === 'TAX_WITH_RETURN')}
                      onClick={onAddLine}
                      className="min-h-11 rounded-lg border border-taxpay-border px-4 font-semibold disabled:opacity-50"
                    >
                      {txt('Add beneficiary / category', 'বরাদ্দ যোগ করুন')}
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-11 rounded-lg bg-taxpay-primary px-5 font-semibold text-white disabled:opacity-50"
                    >
                      {saving ? txt('Saving…', 'সংরক্ষণ হচ্ছে…') : txt('Save payment record', 'পেমেন্ট রেকর্ড সংরক্ষণ করুন')}
                    </button>
                  </div>
                </PaymentFormSection>
              </div>
              <PaymentLiveSummary
                language={language}
                category={simulationCategoryLabels[parentCategory][bn ? 'bn' : 'en']}
                categoryCode={parentCategory}
                year={lines.length === 1 ? lines[0].assessmentYear : undefined}
                amount={lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0)}
                breakdown={lines.map((line, index) => ({
                  label: `${txt('Allocation', 'বরাদ্দ')} ${index + 1} · ${line.beneficiary}`,
                  value: Number(line.amount) || 0,
                }))}
              />
            </div>
            {submitMessage && (
              <p role="status" aria-live="polite" className="text-sm font-semibold text-taxpay-text">
                {submitMessage}
              </p>
            )}
          </form>
        </>
      )}
    </section>
  );
}

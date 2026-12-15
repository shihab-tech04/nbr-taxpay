import React from 'react';
import type { Language } from '../../../types/tax';
import { TaxPayAssessmentYearFilter, TaxPayCompactCellList, TaxPayOfficeRegisterFilters } from '../../ui/TaxPayDataTable';
import { UiSelect } from '../../ui/Controls';
import { PAYMENT_TAG_GROUPS, type PaymentTagGroup } from '../../../services/beneficiaryPaymentTags';
import {
  CANONICAL_PAYMENT_STATUS_ORDER,
  canonicalPaymentStatusLabel,
  type CanonicalPaymentStatus,
} from '../../../services/paymentStatusLifecycle';
import { STORY_KIND_LABELS, STORY_TAX_YEARS, type StoryKind } from './storyFixture';

export interface ActivityBeneficiaryPerson {
  name: string;
  tin: string;
  saved: boolean;
  tag?: string | null;
  amountMinor: number | null;
  heads: string[];
  assessmentYears: string[];
}

export const User1TransactionBeneficiaryCell: React.FC<{
  language: Language;
  recipients: ActivityBeneficiaryPerson[];
  compact: boolean;
  canOpenBeneficiaryProfile: boolean;
  onOpenBeneficiary: (tin: string) => void;
  onShowAll: () => void;
}> = ({ language, recipients, compact, canOpenBeneficiaryProfile, onOpenBeneficiary, onShowAll }) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

  const renderPerson = (person: ActivityBeneficiaryPerson) => (
    <div className="min-w-0 break-words">
      {person.saved && canOpenBeneficiaryProfile ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpenBeneficiary(person.tin);
          }}
          className={`${compact ? 'taxpay-recipient-inline-link min-h-9 ' : 'min-h-9 '}text-left font-semibold text-taxpay-primary underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary`}
          aria-label={tr('Open beneficiary profile for ', 'উপকারভোগীর প্রোফাইল খুলুন: ') + person.name}
        >
          {person.name}
        </button>
      ) : (
        <span className="font-semibold text-taxpay-text">{person.name}</span>
      )}
      {!compact && <span className="ml-2 text-sm text-taxpay-muted">· {person.tag ?? tr('Tag not saved', 'ট্যাগ সংরক্ষিত নেই')}</span>}
      {!compact && (
        <p className="break-all text-sm text-taxpay-muted">
          {person.tin}
          {person.amountMinor !== null && (
            <span>
              {' '}
              · {tr('Allocated', 'বরাদ্দ')}: ৳ {(person.amountMinor / 100).toLocaleString(bn ? 'bn-BD' : 'en-BD')}
            </span>
          )}
        </p>
      )}
      {!compact && person.heads.length > 0 && (
        <p className="text-sm text-taxpay-muted">
          {person.heads.join(', ')}
          {person.assessmentYears.length > 0 ? ` · ${person.assessmentYears.join(', ')}` : ''}
        </p>
      )}
    </div>
  );

  return (
    <div
      className={compact ? 'taxpayer-transaction-beneficiaries--compact' : 'mt-2 space-y-1 border-t border-taxpay-border pt-2 text-sm'}
      data-testid="transaction-beneficiaries"
      aria-label={tr('Paid for', 'যার কর পরিশোধ করা হয়েছে')}
    >
      {!recipients.length ? (
        <p className="text-sm text-taxpay-muted">{tr('No beneficiary linked', 'উপকারভোগীর তথ্য সংযুক্ত নেই')}</p>
      ) : compact ? (
        <TaxPayCompactCellList
          items={recipients}
          getKey={(person) => person.tin}
          renderItem={renderPerson}
          moreLabel={(hidden, total) => tr(`+${hidden} more · View all ${total}`, `আরও ${hidden} জন · মোট ${total} জন দেখুন`)}
          onShowAll={onShowAll}
        />
      ) : (
        recipients.map((person) => <React.Fragment key={person.tin}>{renderPerson(person)}</React.Fragment>)
      )}
    </div>
  );
};

export const User1TransactionFilterFields: React.FC<{
  language: Language;
  open: boolean;
  assessmentYear: string;
  availableYears: readonly string[];
  onAssessmentYearChange: (value: string) => void;
  kind: StoryKind | 'all';
  onKindChange: (value: StoryKind | 'all') => void;
  monthFilter: string;
  availableHistoryMonths: string[];
  onMonthChange: (value: string) => void;
  status: CanonicalPaymentStatus | 'all';
  onStatusChange: (value: CanonicalPaymentStatus | 'all') => void;
  beneficiaryFilter: string;
  availableTransactionBeneficiaries: Array<{ tin: string; name: string }>;
  onBeneficiaryChange: (value: string) => void;
  paymentTagFilter: 'all' | PaymentTagGroup | 'own';
  onPaymentTagChange: (value: 'all' | PaymentTagGroup | 'own') => void;
  paymentTagLabel: (group: PaymentTagGroup | 'own') => string;
}> = ({
  language,
  open,
  assessmentYear,
  availableYears,
  onAssessmentYearChange,
  kind,
  onKindChange,
  monthFilter,
  availableHistoryMonths,
  onMonthChange,
  status,
  onStatusChange,
  beneficiaryFilter,
  availableTransactionBeneficiaries,
  onBeneficiaryChange,
  paymentTagFilter,
  onPaymentTagChange,
  paymentTagLabel,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

  return (
    <TaxPayOfficeRegisterFilters open={open} className="taxpayer-transaction-filters taxpayer-convay-table-filters" testId="convay-table-filters">
      <TaxPayAssessmentYearFilter
        language={language}
        value={assessmentYear}
        options={availableYears}
        onChange={onAssessmentYearChange}
      />
      <label className="taxpayer-transaction-filter">
        <span>{tr('Payment type', 'পেমেন্টের ধরন')}</span>
        <UiSelect className="text-sm" aria-label={tr('Transaction category', 'লেনদেনের ধরন')} value={kind} onChange={(e) => onKindChange(e.target.value as StoryKind | 'all')}>
          <option value="all">{tr('All types', 'সব ধরন')}</option>
          {(Object.keys(STORY_KIND_LABELS) as StoryKind[]).map((k) => (
            <option key={k} value={k}>
              {tr(...STORY_KIND_LABELS[k])}
            </option>
          ))}
        </UiSelect>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('Calendar month', 'ক্যালেন্ডার মাস')}</span>
        <UiSelect
          className="text-sm"
          aria-label={tr('Transaction month', 'লেনদেনের মাস')}
          value={availableHistoryMonths.includes(monthFilter) ? monthFilter : 'all'}
          onChange={(e) => onMonthChange(e.target.value)}
        >
          <option value="all">{tr('All months', 'সব মাস')}</option>
          {availableHistoryMonths.map((month) => (
            <option key={month} value={month}>
              {new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))}
            </option>
          ))}
        </UiSelect>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('Status', 'অবস্থা')}</span>
        <UiSelect className="text-sm" aria-label={tr('Transaction status', 'লেনদেনের অবস্থা')} value={status} onChange={(e) => onStatusChange(e.target.value as CanonicalPaymentStatus | 'all')}>
          <option value="all">{tr('All statuses', 'সব অবস্থা')}</option>
          {CANONICAL_PAYMENT_STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {canonicalPaymentStatusLabel(s, language)}
            </option>
          ))}
        </UiSelect>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('Beneficiary', 'উপকারভোগী')}</span>
        <UiSelect className="text-sm" aria-label={tr('Filter transactions by beneficiary', 'উপকারভোগী অনুযায়ী লেনদেন ফিল্টার')} value={beneficiaryFilter} onChange={(event) => onBeneficiaryChange(event.target.value)}>
          <option value="all">{tr('All beneficiaries', 'সব উপকারভোগী')}</option>
          {availableTransactionBeneficiaries.map((person) => (
            <option key={person.tin} value={person.tin}>
              {person.name} · {person.tin}
            </option>
          ))}
        </UiSelect>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('Beneficiary tag', 'উপকারভোগীর ট্যাগ')}</span>
        <UiSelect
          className="text-sm"
          aria-label={tr('Filter transactions by beneficiary tag', 'উপকারভোগীর ট্যাগ দিয়ে লেনদেন ফিল্টার')}
          value={paymentTagFilter}
          onChange={(event) => onPaymentTagChange(event.target.value as 'all' | PaymentTagGroup | 'own')}
        >
          <option value="all">{tr('All tags', 'সব ট্যাগ')}</option>
          <option value="own">{paymentTagLabel('own')}</option>
          {PAYMENT_TAG_GROUPS.map((group) => (
            <option key={group} value={group}>
              {paymentTagLabel(group)}
            </option>
          ))}
        </UiSelect>
      </label>
    </TaxPayOfficeRegisterFilters>
  );
};

export const User1YearSelect: React.FC<{
  language: Language;
  route: string;
  historyYear: string;
  correctionYear: string;
  year: string;
  availableYears: string[];
  onChangeYear: (nextYear: string) => void;
  compact?: boolean;
}> = ({ language, route, historyYear, correctionYear, year, availableYears, onChangeYear, compact = false }) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  const options =
    route === 'history'
      ? ['all', ...availableYears]
      : route === 'corrections'
        ? ['all', ...new Set([...availableYears, ...STORY_TAX_YEARS.map((x) => x.year)])]
        : availableYears;
  const selectControl = (
    <UiSelect
      aria-label={tr('Assessment year', 'করবর্ষ')}
      className={compact ? 'taxpay-toolbar-year-select !w-auto min-h-11 rounded-[10px] border-taxpay-border bg-white px-3 text-sm font-semibold text-taxpay-text' : '!w-auto text-sm text-taxpay-text'}
      value={route === 'history' ? historyYear : route === 'corrections' ? correctionYear : year}
      onChange={(e) => onChangeYear(e.target.value)}
    >
      {options.map((value) => (
        <option key={value} value={value}>
          {value === 'all' ? tr('All years', 'সব করবর্ষ') : value === '—' ? tr('Unknown assessment year', 'অজ্ঞাত করবর্ষ') : value}
        </option>
      ))}
    </UiSelect>
  );
  if (compact) return selectControl;
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-taxpay-muted">
      {tr('Assessment year', 'করবর্ষ')}
      {selectControl}
    </label>
  );
};

import React from 'react';
import type { Language } from '../../../types/tax';
import {
  TaxPayActiveFilterChips,
  TaxPayOfficeRegisterFilters,
  TaxPayOfficeRegisterFooter,
  TaxPayOfficeRegisterToolbar,
  TaxPayTableState,
} from '../../ui/TaxPayDataTable';
import { TaxPayTransactionGrid, TransactionSummaryCell, type TransactionParty } from '../../ui/TaxPayTransactionGrid';
import { UiButton, UiSelect } from '../../ui/Controls';
import {
  STORY_KIND_LABELS,
  STORY_PANEL_CLASS,
  STORY_STATE_LABELS,
  type StoryRecordItem,
  type StoryState,
} from './storyFixture';

export interface User1TransactionCells {
  head: (item: StoryRecordItem) => React.ReactNode;
  date: (item: StoryRecordItem) => React.ReactNode;
  by: (item: StoryRecordItem) => React.ReactNode;
  for: (item: StoryRecordItem) => React.ReactNode;
  status: (item: StoryRecordItem) => React.ReactNode;
  amount: (item: StoryRecordItem) => React.ReactNode;
}

export interface User1DocumentsSectionProps {
  language: Language;
  documentSearch: string;
  onDocumentSearchChange: (value: string) => void;
  documentRecords: readonly StoryRecordItem[];
  totalCount: number;
  sqlLoading: boolean;
  sqlLoadError: boolean;
  onRetryPayments: () => void;
  onSelect: (item: StoryRecordItem) => void;
  transactionCells: User1TransactionCells;
  transactionHeads: (item: StoryRecordItem) => string[];
}

export const User1DocumentsSection: React.FC<User1DocumentsSectionProps> = ({
  language,
  documentSearch,
  onDocumentSearchChange,
  documentRecords,
  totalCount,
  sqlLoading,
  sqlLoadError,
  onRetryPayments,
  onSelect,
  transactionCells,
  transactionHeads,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);

  return (
    <>
      <section className={STORY_PANEL_CLASS} data-testid="issued-tax-credit-certificates" aria-labelledby="sample-tax-credit-certificates-title">
        <h2 id="sample-tax-credit-certificates-title" className="text-base font-semibold">
          {tr('Tax credit certificates', 'কর ক্রেডিট সনদপত্র')}
        </h2>
        <p className="mt-2 text-sm text-taxpay-muted" role="status">
          {tr(
            'No issuer-verified tax credit certificates are linked to this account. Payment records below are not issued tax credit certificates.',
            'এই অ্যাকাউন্টে ইস্যুকারী কর্তৃপক্ষের যাচাইকৃত কর ক্রেডিট সনদপত্র নেই। নিচের পেমেন্ট রেকর্ড ইস্যুকৃত কর ক্রেডিট সনদপত্র নয়।',
          )}
        </p>
      </section>
      <section className={`${STORY_PANEL_CLASS} taxpayer-records-panel taxpay-office-register-frame`} aria-labelledby="taxpayer-documents-heading">
        <TaxPayOfficeRegisterToolbar
          language={language}
          id="taxpayer-documents-heading"
          title={tr('Payment records and supporting references', 'পেমেন্ট রেকর্ড ও সহায়ক রেফারেন্স')}
          description={tr(
            'Open a record to check its payment details. A recorded entry is not itself an issued certificate.',
            'পেমেন্টের বিস্তারিত দেখতে রেকর্ড খুলুন। নথিভুক্ত তথ্য নিজে কোনো ইস্যুকৃত সনদ নয়।',
          )}
          count={documentRecords.length}
          total={totalCount}
          countLabel={tr('records', 'রেকর্ড')}
          searchValue={documentSearch}
          onSearchChange={onDocumentSearchChange}
          searchLabel={tr('Search payment references', 'পেমেন্ট রেফারেন্স খুঁজুন')}
          searchPlaceholder={tr('Search name or reference', 'নাম বা রেফারেন্স খুঁজুন')}
        />
        <TaxPayActiveFilterChips
          language={language}
          clearLabel={tr('Clear search', 'অনুসন্ধান মুছুন')}
          onClear={() => onDocumentSearchChange('')}
          filters={
            documentSearch.trim()
              ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + documentSearch.trim(), onRemove: () => onDocumentSearchChange('') }]
              : []
          }
        />
        {documentRecords.length ? (
          <div>
            <TaxPayTransactionGrid
              language={language}
              rows={documentRecords}
              getRowKey={(x) => x.id}
              ariaLabel={tr('Payment records and supporting references', 'পেমেন্ট রেকর্ড ও সহায়ক রেফারেন্স')}
              testId="user1-document-table"
              mobileTestId="user1-document-cards"
              onViewRow={onSelect}
              cells={{
                ...transactionCells,
                head: (item) => (
                  <>
                    <TransactionSummaryCell
                      language={language}
                      values={transactionHeads(item).length ? transactionHeads(item) : [item.title]}
                      secondary={item.typeLabel ?? tr(...STORY_KIND_LABELS[item.kind])}
                      reference={item.ref}
                    />
                    {item.challan && item.challan !== item.ref && <p className="text-sm text-taxpay-muted break-all">{item.challan}</p>}
                  </>
                ),
              }}
            />
          </div>
        ) : sqlLoading ? (
          <TaxPayTableState>{tr('Loading payment records…', 'পেমেন্ট রেকর্ড লোড হচ্ছে…')}</TaxPayTableState>
        ) : sqlLoadError ? (
          <TaxPayTableState
            tone="error"
            description={tr('Recorded payments could not be verified.', 'সংরক্ষিত পেমেন্ট যাচাই করা যায়নি।')}
            action={
              <UiButton type="button" variant="outline" className="text-sm" onClick={onRetryPayments}>
                {tr('Retry', 'আবার চেষ্টা করুন')}
              </UiButton>
            }
          />
        ) : (
          <TaxPayTableState>
            {documentSearch
              ? tr('No payment records match this search.', 'এই অনুসন্ধানে কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।')
              : tr('No recorded payment references for this assessment year.', 'এই করবর্ষে কোনো পেমেন্ট রেফারেন্স নেই।')}
          </TaxPayTableState>
        )}
        <TaxPayOfficeRegisterFooter
          shown={documentRecords.length}
          total={totalCount}
          labels={{ showing: tr('Showing', 'দেখানো হচ্ছে'), of: tr('of', 'মোট'), records: tr('records', 'রেকর্ড') }}
        />
      </section>
    </>
  );
};

export interface User1ExceptionsSectionProps {
  language: Language;
  showIllustrativeRecords: boolean;
  allCorrectionRecords: readonly StoryRecordItem[];
  correctionRecords: readonly StoryRecordItem[];
  caseSearch: string;
  onCaseSearchChange: (value: string) => void;
  caseStatus: StoryState | 'all';
  onCaseStatusChange: (value: StoryState | 'all') => void;
  caseFiltersExpanded: boolean;
  onToggleCaseFilters: () => void;
  onSelect: (item: StoryRecordItem) => void;
  transactionCells: User1TransactionCells;
}

export const User1ExceptionsSection: React.FC<User1ExceptionsSectionProps> = ({
  language,
  showIllustrativeRecords,
  allCorrectionRecords,
  correctionRecords,
  caseSearch,
  onCaseSearchChange,
  caseStatus,
  onCaseStatusChange,
  caseFiltersExpanded,
  onToggleCaseFilters,
  onSelect,
  transactionCells,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);

  const metricCard = (title: string, titleBn: string, value: string, subtitle: string, subtitleBn: string) => (
    <article className={STORY_PANEL_CLASS}>
      <p className="text-sm font-medium text-taxpay-muted">{tr(title, titleBn)}</p>
      <p className="mt-2 text-xl font-semibold tabular-nums text-taxpay-text">{value}</p>
      <p className="mt-1 text-sm leading-6 text-taxpay-muted">{tr(subtitle, subtitleBn)}</p>
    </article>
  );

  return (
    <>
      {!showIllustrativeRecords && (
        <p role="status" className="text-sm text-taxpay-muted">
          {tr(
            'Only verified payment records are shown. Correction status requires the account correction register.',
            'শুধু যাচাইকৃত পেমেন্ট রেকর্ড দেখানো হচ্ছে। সংশোধনের অবস্থা দেখতে অ্যাকাউন্ট সংশোধন রেজিস্টার প্রয়োজন।',
          )}
        </p>
      )}
      {showIllustrativeRecords && (
        <div className="grid gap-3 sm:grid-cols-3">
          {metricCard(
            'Awaiting reconciliation',
            'সমন্বয়ের অপেক্ষায়',
            String(allCorrectionRecords.filter((x) => x.state === 'PENDING').length),
            'Not yet counted as a tax credit',
            'এখনো কর ক্রেডিট হিসেবে গণনা হয়নি',
          )}
          {metricCard(
            'Refund or adjustment inquiries',
            'ফেরত বা সমন্বয়ের আবেদন',
            String(allCorrectionRecords.filter((x) => x.state === 'REQUESTED').length),
            'A request does not mean approval',
            'আবেদন মানেই অনুমোদন নয়',
          )}
          {metricCard(
            'Failed, reversed or disputed',
            'ব্যর্থ, প্রত্যাবর্তিত বা বিরোধপূর্ণ',
            String(allCorrectionRecords.filter((x) => ['DISPUTED', 'FAILED', 'REVERSED'].includes(x.state)).length),
            'Excluded from confirmed tax credits',
            'নিশ্চিত কর ক্রেডিটে অন্তর্ভুক্ত নয়',
          )}
        </div>
      )}
      <section className={`${STORY_PANEL_CLASS} taxpayer-records-panel taxpay-office-register-frame`} aria-labelledby="taxpayer-exceptions-heading">
        <TaxPayOfficeRegisterToolbar
          language={language}
          id="taxpayer-exceptions-heading"
          title={tr('Cases requiring attention', 'যেসব বিষয়ে নজর দেওয়া প্রয়োজন')}
          description={tr(
            'Review the recorded reason and status. These entries do not establish a tax credit.',
            'নথিভুক্ত কারণ ও অবস্থা দেখুন। এসব এন্ট্রি কর ক্রেডিট নিশ্চিত করে না।',
          )}
          count={correctionRecords.length}
          total={allCorrectionRecords.length}
          countLabel={tr('cases', 'বিষয়')}
          searchValue={caseSearch}
          onSearchChange={onCaseSearchChange}
          searchLabel={tr('Search case references', 'বিষয়ের রেফারেন্স খুঁজুন')}
          searchPlaceholder={tr('Search case or reference', 'বিষয় বা রেফারেন্স খুঁজুন')}
          filterLabel={tr('Filter', 'ফিল্টার')}
          filtersOpen={caseFiltersExpanded}
          onToggleFilters={onToggleCaseFilters}
        />
        <TaxPayOfficeRegisterFilters open={caseFiltersExpanded} className="taxpayer-transaction-filters taxpay-record-page-filters">
          <label className="taxpayer-transaction-filter">
            <span>{tr('Status', 'অবস্থা')}</span>
            <UiSelect
              className="!w-auto text-sm"
              value={caseStatus}
              aria-label={tr('Filter case status', 'বিষয়ের অবস্থা ফিল্টার')}
              onChange={(e) => onCaseStatusChange(e.target.value as StoryState | 'all')}
            >
              <option value="all">{tr('All statuses', 'সব অবস্থা')}</option>
              {(['PENDING', 'FAILED', 'REVERSED', 'DISPUTED', 'REQUESTED'] as const).map((state) => (
                <option key={state} value={state}>
                  {tr(...STORY_STATE_LABELS[state])}
                </option>
              ))}
            </UiSelect>
          </label>
        </TaxPayOfficeRegisterFilters>
        <TaxPayActiveFilterChips
          language={language}
          clearLabel={tr('Clear all', 'সব ফিল্টার মুছুন')}
          onClear={() => {
            onCaseSearchChange('');
            onCaseStatusChange('all');
          }}
          filters={[
            ...(caseSearch.trim()
              ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + caseSearch.trim(), onRemove: () => onCaseSearchChange('') }]
              : []),
            ...(caseStatus !== 'all'
              ? [{ key: 'status', label: tr(...STORY_STATE_LABELS[caseStatus]), onRemove: () => onCaseStatusChange('all') }]
              : []),
          ]}
        />
        {correctionRecords.length ? (
          <div>
            <TaxPayTransactionGrid
              language={language}
              rows={correctionRecords}
              getRowKey={(x) => x.id}
              ariaLabel={tr('Correction and exception cases', 'সংশোধন ও ব্যতিক্রমের তালিকা')}
              testId="user1-correction-table"
              mobileTestId="user1-correction-cards"
              onViewRow={onSelect}
              cells={transactionCells}
            />
          </div>
        ) : (
          <TaxPayTableState>
            {caseSearch || caseStatus !== 'all'
              ? tr('No cases match the selected filters.', 'নির্বাচিত ফিল্টারে কোনো বিষয় পাওয়া যায়নি।')
              : showIllustrativeRecords
                ? tr('No unresolved or disputed records for this assessment year.', 'এই করবর্ষে কোনো অমীমাংসিত বা বিরোধপূর্ণ রেকর্ড নেই।')
                : tr('Correction register status unavailable.', 'সংশোধন রেজিস্টারের অবস্থা পাওয়া যাচ্ছে না।')}
          </TaxPayTableState>
        )}
        <TaxPayOfficeRegisterFooter
          shown={correctionRecords.length}
          total={allCorrectionRecords.length}
          labels={{ showing: tr('Showing', 'দেখানো হচ্ছে'), of: tr('of', 'মোট'), records: tr('cases', 'বিষয়') }}
        />
      </section>
    </>
  );
};

export type { TransactionParty };

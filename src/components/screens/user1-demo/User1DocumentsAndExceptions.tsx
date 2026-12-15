import React, { useState } from 'react';
import type { Language } from '../../../types/tax';
import {
  TaxPayAssessmentYearFilter,
  TaxPayTablePagination,
  TaxPayTableState,
  TaxPayUnifiedTableSection,
} from '../../ui/TaxPayDataTable';
import { TaxPayTransactionGrid, TransactionSummaryCell, type TransactionParty } from '../../ui/TaxPayTransactionGrid';
import { UiButton, UiSelect } from '../../ui/Controls';
import { countActiveTableFilters, downloadTableCsv, paginateRows } from '../../../utils/unifiedTableHelpers';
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
  documentYear: string;
  availableYears: readonly string[];
  onDocumentYearChange: (year: string) => void;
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
  documentYear,
  availableYears,
  onDocumentYearChange,
  documentRecords,
  totalCount,
  sqlLoading,
  sqlLoadError,
  onRetryPayments,
  onSelect,
  transactionCells,
  transactionHeads,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const paged = paginateRows(documentRecords, page, perPage);
  const activeFilterCount = countActiveTableFilters([documentYear]);

  const exportDocumentsCsv = () => {
    if (!documentRecords.length) return;
    downloadTableCsv(
      `Sohojkor_payment_references_${documentYear}.csv`,
      [
        tr('Date', 'তারিখ'),
        tr('Assessment year', 'করবর্ষ'),
        tr('Payment head', 'করের খাত'),
        tr('Reference', 'রেফারেন্স'),
        tr('Challan', 'চালান'),
        tr('Amount (BDT)', 'পরিমাণ (টাকা)'),
      ],
      documentRecords.map((item) => [
        item.date,
        (item.years?.length ? item.years.join('; ') : item.year) || '',
        transactionHeads(item).join('; ') || item.title,
        item.ref,
        item.challan ?? '',
        item.amount,
      ]),
    );
  };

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
      <TaxPayUnifiedTableSection
        id="taxpayer-documents-heading"
        className={STORY_PANEL_CLASS}
        language={language}
        title={tr('Payment records and supporting references', 'পেমেন্ট রেকর্ড ও সহায়ক রেফারেন্স')}
        description={tr(
          'Open a record to check its payment details. A recorded entry is not itself an issued certificate.',
          'পেমেন্টের বিস্তারিত দেখতে রেকর্ড খুলুন। নথিভুক্ত তথ্য নিজে কোনো ইস্যুকৃত সনদ নয়।',
        )}
        count={documentRecords.length}
        total={totalCount}
        countLabel={tr('records', 'রেকর্ড')}
        searchValue={documentSearch}
        onSearchChange={(val) => {
          onDocumentSearchChange(val);
          setPage(1);
        }}
        searchLabel={tr('Search payment references', 'পেমেন্ট রেফারেন্স খুঁজুন')}
        searchPlaceholder={tr('Search name or reference', 'নাম বা রেফারেন্স খুঁজুন')}
        filtersOpen={filtersOpen}
        onToggleFilters={() => setFiltersOpen((open) => !open)}
        filterLabel={tr('Filter', 'ফিল্টার')}
        activeFilterCount={activeFilterCount}
        filters={
          <TaxPayAssessmentYearFilter
            language={language}
            value={documentYear}
            options={availableYears}
            onChange={(nextYear) => {
              onDocumentYearChange(nextYear);
              setPage(1);
            }}
          />
        }
        onDownload={exportDocumentsCsv}
        downloadLabel={tr('Download CSV', 'CSV ডাউনলোড')}
        downloadDisabled={documentRecords.length === 0}
        clearFiltersLabel={tr('Clear all', 'সব ফিল্টার মুছুন')}
        onClearFilters={() => {
          onDocumentSearchChange('');
          onDocumentYearChange('all');
          setPage(1);
        }}
        activeFilters={[
          ...(documentSearch.trim()
            ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + documentSearch.trim(), onRemove: () => { onDocumentSearchChange(''); setPage(1); } }]
            : []),
          ...(documentYear !== 'all'
            ? [{ key: 'year', label: tr('Assessment year: ', 'করবর্ষ: ') + documentYear, onRemove: () => { onDocumentYearChange('all'); setPage(1); } }]
            : []),
        ]}
        footer={
          <TaxPayTablePagination
            language={language}
            page={paged.page}
            perPage={perPage}
            total={documentRecords.length}
            onPageChange={setPage}
            alwaysShow
            pageSizes={[10, 20, 50]}
            onPerPageChange={(size) => {
              setPerPage(size);
              setPage(1);
            }}
          />
        }
      >
        {documentRecords.length ? (
          <div>
            <TaxPayTransactionGrid
              language={language}
              rows={paged.rows}
              getRowKey={(x) => x.id}
              ariaLabel={tr('Payment records and supporting references', 'পেমেন্ট রেকর্ড ও সহায়ক রেফারেন্স')}
              testId="user1-document-table"
              mobileTestId="user1-document-cards"
              onViewRow={onSelect}
              cells={{
                ...transactionCells,
                head: (item) => (
                  <TransactionSummaryCell
                    language={language}
                    values={transactionHeads(item).length ? transactionHeads(item) : [item.title]}
                    secondary={item.typeLabel ?? tr(...STORY_KIND_LABELS[item.kind])}
                  />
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
            {documentSearch || documentYear !== 'all'
              ? tr('No payment records match the selected filters.', 'নির্বাচিত ফিল্টারে কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।')
              : tr('No recorded payment references yet.', 'এখনও কোনো পেমেন্ট রেফারেন্স নথিভুক্ত নেই।')}
          </TaxPayTableState>
        )}
      </TaxPayUnifiedTableSection>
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
  caseYear: string;
  availableYears: readonly string[];
  onCaseYearChange: (year: string) => void;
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
  caseYear,
  availableYears,
  onCaseYearChange,
  caseStatus,
  onCaseStatusChange,
  caseFiltersExpanded,
  onToggleCaseFilters,
  onSelect,
  transactionCells,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const paged = paginateRows(correctionRecords, page, perPage);
  const activeFilterCount = countActiveTableFilters([caseYear, caseStatus]);

  const exportExceptionsCsv = () => {
    if (!correctionRecords.length) return;
    downloadTableCsv(
      `Sohojkor_cases_${caseYear}.csv`,
      [
        tr('Date', 'তারিখ'),
        tr('Assessment year', 'করবর্ষ'),
        tr('Title', 'শিরোনাম'),
        tr('Reference', 'রেফারেন্স'),
        tr('Status', 'অবস্থা'),
        tr('Amount (BDT)', 'পরিমাণ (টাকা)'),
      ],
      correctionRecords.map((item) => [
        item.date,
        (item.years?.length ? item.years.join('; ') : item.year) || '',
        item.title,
        item.ref,
        tr(...STORY_STATE_LABELS[item.state]),
        item.amount,
      ]),
    );
  };

  const metricCard = (title: string, titleBn: string, value: string, subtitle: string, subtitleBn: string) => (
    <article className={STORY_PANEL_CLASS}>
      <p className="text-sm font-normal text-taxpay-muted">{tr(title, titleBn)}</p>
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
      <TaxPayUnifiedTableSection
        id="taxpayer-exceptions-heading"
        className={STORY_PANEL_CLASS}
        language={language}
        title={tr('Cases requiring attention', 'যেসব বিষয়ে নজর দেওয়া প্রয়োজন')}
        description={tr(
          'Review the recorded reason and status. These entries do not establish a tax credit.',
          'নথিভুক্ত কারণ ও অবস্থা দেখুন। এসব এন্ট্রি কর ক্রেডিট নিশ্চিত করে না।',
        )}
        count={correctionRecords.length}
        total={allCorrectionRecords.length}
        countLabel={tr('cases', 'বিষয়')}
        searchValue={caseSearch}
        onSearchChange={(val) => {
          onCaseSearchChange(val);
          setPage(1);
        }}
        searchLabel={tr('Search case references', 'বিষয়ের রেফারেন্স খুঁজুন')}
        searchPlaceholder={tr('Search case or reference', 'বিষয় বা রেফারেন্স খুঁজুন')}
        filterLabel={tr('Filter', 'ফিল্টার')}
        filtersOpen={caseFiltersExpanded}
        onToggleFilters={onToggleCaseFilters}
        activeFilterCount={activeFilterCount}
        filtersClassName="taxpayer-transaction-filters"
        filters={
          <>
            <TaxPayAssessmentYearFilter
              language={language}
              value={caseYear}
              options={availableYears}
              onChange={(nextYear) => {
                onCaseYearChange(nextYear);
                setPage(1);
              }}
            />
            <label className="taxpayer-transaction-filter">
              <span>{tr('Status', 'অবস্থা')}</span>
              <UiSelect
                className="text-sm"
                value={caseStatus}
                aria-label={tr('Filter case status', 'বিষয়ের অবস্থা ফিল্টার')}
                onChange={(e) => {
                  onCaseStatusChange(e.target.value as StoryState | 'all');
                  setPage(1);
                }}
              >
                <option value="all">{tr('All statuses', 'সব অবস্থা')}</option>
                {(['PENDING', 'FAILED', 'REVERSED', 'DISPUTED', 'REQUESTED'] as const).map((state) => (
                  <option key={state} value={state}>
                    {tr(...STORY_STATE_LABELS[state])}
                  </option>
                ))}
              </UiSelect>
            </label>
          </>
        }
        onDownload={exportExceptionsCsv}
        downloadLabel={tr('Download CSV', 'CSV ডাউনলোড')}
        downloadDisabled={correctionRecords.length === 0}
        clearFiltersLabel={tr('Clear all', 'সব ফিল্টার মুছুন')}
        onClearFilters={() => {
          onCaseSearchChange('');
          onCaseYearChange('all');
          onCaseStatusChange('all');
          setPage(1);
        }}
        activeFilters={[
          ...(caseSearch.trim()
            ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + caseSearch.trim(), onRemove: () => { onCaseSearchChange(''); setPage(1); } }]
            : []),
          ...(caseYear !== 'all'
            ? [{ key: 'year', label: tr('Assessment year: ', 'করবর্ষ: ') + caseYear, onRemove: () => { onCaseYearChange('all'); setPage(1); } }]
            : []),
          ...(caseStatus !== 'all'
            ? [{ key: 'status', label: tr(...STORY_STATE_LABELS[caseStatus]), onRemove: () => { onCaseStatusChange('all'); setPage(1); } }]
            : []),
        ]}
        footer={
          <TaxPayTablePagination
            language={language}
            page={paged.page}
            perPage={perPage}
            total={correctionRecords.length}
            onPageChange={setPage}
            alwaysShow
            pageSizes={[10, 20, 50]}
            onPerPageChange={(size) => {
              setPerPage(size);
              setPage(1);
            }}
            labels={
              bn
                ? { previous: 'আগের', next: 'পরের', showing: 'দেখানো হচ্ছে', of: 'মোট', records: 'বিষয়', page: 'পৃষ্ঠা' }
                : { previous: 'Previous', next: 'Next', showing: 'Showing', of: 'of', records: 'cases', page: 'Page' }
            }
          />
        }
      >
        {correctionRecords.length ? (
          <div>
            <TaxPayTransactionGrid
              language={language}
              rows={paged.rows}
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
            {caseSearch || caseStatus !== 'all' || caseYear !== 'all'
              ? tr('No cases match the selected filters.', 'নির্বাচিত ফিল্টারে কোনো বিষয় পাওয়া যায়নি।')
              : showIllustrativeRecords
                ? tr('No unresolved or disputed records.', 'কোনো অমীমাংসিত বা বিরোধপূর্ণ রেকর্ড নেই।')
                : tr('Correction register status unavailable.', 'সংশোধন রেজিস্টারের অবস্থা পাওয়া যাচ্ছে না।')}
          </TaxPayTableState>
        )}
      </TaxPayUnifiedTableSection>
    </>
  );
};

export type { TransactionParty };

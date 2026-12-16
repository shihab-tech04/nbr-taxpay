import React, { useState } from 'react';
import type { Language } from '../../../types/tax';
import {
  TaxPayAssessmentYearFilter,
  TaxPayTablePagination,
  TaxPayTableState,
  TaxPayUnifiedTableSection,
} from '../../ui/TaxPayDataTable';
import { TaxPayTransactionGrid, TransactionSummaryCell, type TransactionParty } from '../../ui/TaxPayTransactionGrid';
import { UiButton } from '../../ui/Controls';
import { StatusNoticeCard } from '../../ui/StatusNoticeCard';
import { countActiveTableFilters, downloadTableCsv, paginateRows } from '../../../utils/unifiedTableHelpers';
import {
  STORY_KIND_LABELS,
  STORY_PANEL_CLASS,
  type StoryRecordItem,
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
      <StatusNoticeCard
        testId="issued-tax-credit-certificates"
        titleId="sample-tax-credit-certificates-title"
        className={STORY_PANEL_CLASS}
        title={tr('Tax credit certificates', 'কর ক্রেডিট সনদপত্র')}
        description={tr(
          'No issuer-verified tax credit certificates are linked to this account. Payment records below are not issued tax credit certificates.',
          'এই অ্যাকাউন্টে ইস্যুকারী কর্তৃপক্ষের যাচাইকৃত কর ক্রেডিট সনদপত্র নেই। নিচের পেমেন্ট রেকর্ড ইস্যুকৃত কর ক্রেডিট সনদপত্র নয়।',
        )}
      />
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
        clearFiltersLabel={activeFilterCount === 0 ? tr('Clear search', 'অনুসন্ধান মুছুন') : tr('Clear all', 'সব ফিল্টার মুছুন')}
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
                    reference={[...new Set([item.ref, item.challan].filter(Boolean))].join(' · ')}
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

export type { TransactionParty };

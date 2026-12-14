import React from 'react';
import { formatCurrency } from '../../services/numberFormat';
import {
  buildFinalPreviewGroups,
  formatFinalPreviewWords,
  type FinalPreviewTaxpayerInput,
  type PreviewLanguage,
} from '../../utils/finalPreviewModel';
import { TaxPayUnifiedTable } from './TaxPayDataTable';
import '../../styles/taxpay-final-preview.css';

type Content = React.ReactNode;

export interface UnifiedFinalPreviewProps {
  children: Content;
  className?: string;
  testId?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
}

/**
 * Shared Final Preview layout container across all Sohojkor payment journeys
 * (Logged-in & Walk-in Income/Other Tax, Gift Tax, Travel Tax).
 */
export const UnifiedFinalPreview: React.FC<UnifiedFinalPreviewProps> = ({
  children,
  className = '',
  testId,
  ariaLabel,
  ariaLabelledBy,
}) => (
  <div
    className={['unified-final-preview', className].filter(Boolean).join(' ')}
    data-unified-final-preview="true"
    data-testid={testId}
    aria-label={ariaLabel}
    aria-labelledby={ariaLabelledBy}
  >
    {children}
  </div>
);

export interface UnifiedFinalPreviewCardProps {
  language: PreviewLanguage;
  title?: Content;
  actions?: Content;
  children: Content;
  headingId?: string;
  testId?: string;
  className?: string;
}

/**
 * Unified "Payment details" white bordered card with clean header bar,
 * top-right edit links, and padded inner container for tables/sections.
 */
export const UnifiedFinalPreviewCard: React.FC<UnifiedFinalPreviewCardProps> = ({
  language,
  title,
  actions,
  children,
  headingId = 'unified-v3-review-title',
  testId = 'unified-v3-payment-details',
  className = '',
}) => (
  <section
    className={['payment-review__panel unified-v3-review unified-final-preview__card', className].filter(Boolean).join(' ')}
    aria-labelledby={headingId}
    data-testid={testId}
    data-unified-final-preview="true"
  >
    <div className="payment-review__section-title unified-v3-review__heading unified-final-preview__card-header">
      <h3 id={headingId}>{title ?? (language === 'bn' ? 'পেমেন্টের বিবরণ' : 'Payment details')}</h3>
      {actions}
    </div>
    <div className="unified-final-preview__card-body">
      {children}
    </div>
  </section>
);

export interface UnifiedFinalPreviewAllocationTableProps {
  language: PreviewLanguage;
  taxpayers: readonly FinalPreviewTaxpayerInput[];
  ariaLabel?: string;
}

/**
 * Approved 5-column grouped taxpayer/jurisdiction/head/AY/amount preview table.
 * Desktop renders one semantic table with rowSpan grouping per taxpayer;
 * narrow viewports transform each taxpayer group into a zero-overflow stacked card.
 */
export const UnifiedFinalPreviewAllocationTable: React.FC<UnifiedFinalPreviewAllocationTableProps> = ({
  language,
  taxpayers,
  ariaLabel,
}) => {
  const bn = language === 'bn';
  const groups = buildFinalPreviewGroups(taxpayers, language);

  if (groups.length === 0) {
    return (
      <div className="unified-final-preview__table-frame unified-final-preview__empty" role="status">
        {bn ? 'পর্যালোচনার জন্য কোনো পেমেন্ট বরাদ্দ পাওয়া যায়নি।' : 'No payment allocations available to review.'}
      </div>
    );
  }

  return (
    <div className="unified-final-preview__table-frame" data-testid="unified-final-preview-table-frame">
      <TaxPayUnifiedTable
        className="unified-v3-review__table unified-final-preview__table"
        aria-label={ariaLabel ?? (bn ? 'পেমেন্টের বিবরণ' : 'Payment details')}
      >
        <thead>
          <tr>
            <th scope="col" className="unified-final-preview__col-taxpayer">
              {bn ? 'করদাতা / টিআইএন' : 'Taxpayer / TIN'}
            </th>
            <th scope="col" className="unified-final-preview__col-jurisdiction">
              {bn ? 'কর অধিক্ষেত্র' : 'Tax jurisdiction'}
            </th>
            <th scope="col" className="unified-final-preview__col-head">
              {bn ? 'কর পরিশোধের খাত' : 'Payment head'}
            </th>
            <th scope="col" className="unified-final-preview__col-year">
              {bn ? 'করবর্ষ' : 'Assessment year'}
            </th>
            <th scope="col" className="unified-final-preview__col-amount">
              {bn ? 'পরিমাণ' : 'Amount'}
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group, groupIndex) => {
            const rows = group.lines.length > 0
              ? group.lines
              : [{ id: `${group.id}-empty`, headLabel: '—', assessmentYear: '—', amount: 0 }];
            const spanCount = rows.length;

            return rows.map((line, lineIndex) => {
              const isFirst = lineIndex === 0;
              const isLast = lineIndex === spanCount - 1;
              return (
                <tr
                  key={`${group.id}:${line.id}`}
                  data-taxpayer-group={group.id}
                  data-taxpayer-index={groupIndex}
                  data-taxpayer-first={isFirst ? 'true' : 'false'}
                  data-taxpayer-last={isLast ? 'true' : 'false'}
                  className={[
                    'unified-final-preview__row',
                    isFirst ? 'unified-final-preview__row--group-start' : 'unified-final-preview__row--continuation',
                    groupIndex > 0 && isFirst ? 'unified-final-preview__row--new-group' : '',
                  ].filter(Boolean).join(' ')}
                >
                  {isFirst && (
                    <>
                      <td
                        rowSpan={spanCount}
                        data-col="taxpayer"
                        className="unified-final-preview__cell-taxpayer"
                      >
                        <div className="unified-final-preview__taxpayer-block">
                          <strong className="unified-final-preview__taxpayer-name">{group.name}</strong>
                          <span className="unified-final-preview__taxpayer-tin">{group.maskedTin}</span>
                          <span className="unified-final-preview__taxpayer-tag">{group.classification}</span>
                        </div>
                      </td>
                      <td
                        rowSpan={spanCount}
                        data-col="jurisdiction"
                        className="unified-final-preview__cell-jurisdiction"
                      >
                        <dl
                          className="unified-final-preview__jurisdiction"
                          data-testid="preview-taxpayer-jurisdiction"
                        >
                          {group.jurisdictionLines.map(item => (
                            <div key={item.key} className="unified-final-preview__jurisdiction-line">
                              <dt>{item.label}:{' '}</dt>
                              <dd>{item.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </td>
                    </>
                  )}
                  <td data-col="head" className="unified-final-preview__cell-head">
                    {line.headLabel}
                  </td>
                  <td
                    data-col="year"
                    className="unified-final-preview__cell-year"
                    data-year-prefix={bn ? 'করবর্ষ ' : 'AY '}
                  >
                    {line.assessmentYear}
                  </td>
                  <td data-col="amount" className="unified-final-preview__cell-amount">
                    {formatCurrency(line.amount, language)}
                  </td>
                </tr>
              );
            });
          })}
        </tbody>
      </TaxPayUnifiedTable>
    </div>
  );
};

export interface UnifiedFinalPreviewTotalProps {
  language: PreviewLanguage;
  amount: number;
  formatted: Content;
  label?: Content;
  testId?: string;
  outputTestId?: string;
  wordsTestId?: string;
  className?: string;
}

/**
 * Standalone soft-blue rounded "Payment total" summary band placed below the
 * Payment details card, pairing total label + amount-in-words on the left with
 * the prominent tabular total figure on the right.
 */
export const UnifiedFinalPreviewTotal: React.FC<UnifiedFinalPreviewTotalProps> = ({
  language,
  amount,
  formatted,
  label,
  testId = 'unified-v5-payment-total',
  outputTestId,
  wordsTestId = 'unified-v5-total-in-words',
  className = '',
}) => (
  <section
    className={['unified-v5-review-total unified-final-preview__total', className].filter(Boolean).join(' ')}
    data-testid={testId}
    aria-label={typeof label === 'string' ? label : (language === 'bn' ? 'মোট পেমেন্ট' : 'Payment total')}
  >
    <div className="unified-final-preview__total-copy">
      <strong className="unified-final-preview__total-label">
        {label ?? (language === 'bn' ? 'মোট পেমেন্ট' : 'Payment total')}
      </strong>
      <p className="unified-final-preview__total-words" data-testid={wordsTestId}>
        {formatFinalPreviewWords(amount, language)}
      </p>
    </div>
    <output
      className="unified-final-preview__total-value"
      aria-live="polite"
      data-testid={outputTestId}
    >
      {formatted}
    </output>
  </section>
);

import React from 'react';

export interface FactSummaryItemData {
  key?: string;
  label: string;
  value: React.ReactNode;
}

export interface FactSummaryGridProps {
  items: readonly FactSummaryItemData[];
  className?: string;
}

export const FactSummaryItem: React.FC<FactSummaryItemData> = ({ label, value }) => (
  <div className="min-w-0">
    <dt className="text-sm text-taxpay-muted">{label}</dt>
    <dd className="mt-1 break-words text-sm font-normal text-taxpay-text">{value || '—'}</dd>
  </div>
);

/**
 * Reusable definition-list grid for key/value record details across ledger,
 * payment inspection, and summary views.
 */
export const FactSummaryGrid: React.FC<FactSummaryGridProps> = ({
  items,
  className = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3',
}) => (
  <dl className={className}>
    {items.map((item, index) => (
      <FactSummaryItem key={item.key ?? `${item.label}-${index}`} label={item.label} value={item.value} />
    ))}
  </dl>
);

import React from 'react';
import { useTaxState } from '../../services/taxState';

const activitySections = [
  { route: 'history', en: 'Transactions', bn: 'লেনদেনসমূহ', view: 'transactions' },
  { route: 'history', en: 'Received payments', bn: 'প্রাপ্ত পেমেন্ট', view: 'received' },
  { route: 'journey', en: 'Tax journey', bn: 'কর যাত্রা' },
  { route: 'corrections', en: 'Issues & corrections', bn: 'সমস্যা ও সংশোধন' },
  { route: 'certificates', en: 'Receipts & certificates', bn: 'রসিদ ও সনদপত্র' },
] as const;

/** Unified workspace shell container shared across signed-in taxpayer views. */
export function TaxpayerPageShell({
  as = 'div',
  className = '',
  children,
  ...rest
}: React.HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section';
  'data-testid'?: string;
  'data-taxpay-register-page'?: string;
  'data-payment-source-state'?: string;
  'data-dashboard-view'?: string;
  'data-account-id'?: string;
}) {
  const Tag = as;
  return <Tag data-taxpayer-page-shell="true" className={['taxpayer-page-shell', className].filter(Boolean).join(' ')} {...rest}>
    {children}
  </Tag>;
}

/** Shared heading pattern for taxpayer pages and guest-accessible Beneficiaries. */
export function TaxpayerPageHeading({ title, description, actions, id, className = '' }: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  id?: string;
  className?: string;
}) {
  return <header className={'taxpayer-page-heading ' + className}>
    <div className="taxpayer-page-heading__copy">
      <h1 id={id} className="text-taxpay-text">{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className="taxpayer-page-heading__actions">{actions}</div>}
  </header>;
}

/** Shared horizontal top-controls row: compact inline pill tabs on the left, page-level Add/Create actions on the right. */
export function TaxpayerPageControlsRow({
  tabs,
  actions,
  className = '',
}: {
  tabs?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  if (!tabs && !actions) return null;
  return <div className={['taxpayer-page-controls-row', className].filter(Boolean).join(' ')}>
    {tabs ? <div className="taxpayer-page-controls-row__tabs">{tabs}</div> : <div aria-hidden="true" />}
    {actions && <div className="taxpayer-page-controls-row__actions">{actions}</div>}
  </div>;
}

export type TaxpayerTabItem = {
  id: string;
  label: string;
  active: boolean;
  onSelect: () => void;
  icon?: React.ReactNode;
};

/** Compact inline white rounded pill tab bar matching the unified register design. */
export function TaxpayerTabBar({
  items,
  ariaLabel,
  className = '',
  mode = 'pressed',
}: {
  items: readonly TaxpayerTabItem[];
  ariaLabel: string;
  className?: string;
  mode?: 'page' | 'pressed';
}) {
  return <nav className={['taxpayer-activity-sections', 'taxpayer-tab-bar', className].filter(Boolean).join(' ')} aria-label={ariaLabel}>
    {items.map((item) => (
      <button
        key={item.id}
        type="button"
        onClick={item.onSelect}
        aria-current={mode === 'page' && item.active ? 'page' : undefined}
        aria-pressed={mode === 'pressed' ? item.active : undefined}
        data-active={item.active ? 'true' : 'false'}
      >
        {item.icon}
        <span>{item.label}</span>
      </button>
    ))}
  </nav>;
}

export function TaxpayerActivityTabs({ actions }: { actions?: React.ReactNode } = {}) {
  const { currentRoute, routeParams, language, navigate } = useTaxState();
  const received = routeParams.activityView === 'received';
  const nav = <nav className="taxpayer-activity-sections" aria-label={language === 'bn' ? 'লেনদেনের বিভাগ' : 'Activity sections'}>
    {activitySections.map(section => <button key={section.en} type="button"
      onClick={() => navigate(section.route, 'view' in section && section.view === 'received' ? {activityView:'received'} : {})}
      aria-current={currentRoute === section.route && (!('view' in section) || (section.view === 'received') === received) ? 'page' : undefined}>
      {language === 'bn' ? section.bn : section.en}
    </button>)}
  </nav>;
  if (!actions) return nav;
  return <TaxpayerPageControlsRow tabs={nav} actions={actions} />;
}

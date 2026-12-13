import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, History, ListChecks, Search } from 'lucide-react';
import { paymentAmountSuggestionFor } from '../../services/paymentAmountSuggestions';
import type { DemoUserId } from '../../data/demoUsers';
import { fitsCombinedAllocationCapacity, MAX_COMBINED_ALLOCATIONS } from '../../services/otherTaxCombinedPayment';
import type { Language } from '../../types/tax';
import { RETURN_HEAD_ID } from '../../services/taxWithReturnContract';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { type FrequentTaxHead } from '../../services/paymentFrequentCategories';
import { FrequentPaymentHeadShortcuts } from './FrequentPaymentHeadShortcuts';
import { paymentDraftOwnerScope } from '../../services/accountPaymentFormDrafts';
import { activePreviewSession } from '../../services/previewAccountSession';
import { UiButton, UiInput } from '../ui/Controls';
import '../../styles/taxpay-category-directory.css';
import {
  disconnectedDemoModeEnabled,
  fetchFrequentTaxCategoryHeads,
  grouped,
  isOtherTaxHeadEligible,
  liability,
  OTHER_TAX_YEARS,
  otherTaxAllocationAmount,
  otherTaxAllocationHead,
  otherTaxAllocationTotal,
  returnHead,
  type OtherTaxAllocation,
  type OtherTaxTaxpayer,
} from './other-tax-batch/otherTaxCatalogueHelpers';
import { OtherTaxTaxpayerTabs } from './other-tax-batch/OtherTaxTaxpayerTabs';
import { OtherTaxHeadRow } from './other-tax-batch/OtherTaxHeadRow';

export type { OtherTaxTaxpayer, OtherTaxAllocation };
export {
  OTHER_TAX_YEARS,
  otherTaxAllocationAmount,
  otherTaxAllocationTotal,
  otherTaxAllocationHead,
  isOtherTaxHeadEligible,
};

type CategoryHistory = { status: 'signed-out' | 'loading' | 'ready' | 'unavailable'; ownerKey: string; heads: FrequentTaxHead[] };

type Props = {
  language: Language;
  taxpayers: OtherTaxTaxpayer[];
  lines: OtherTaxAllocation[];
  suggestionTaxpayerIds?: Readonly<Record<string, DemoUserId | null>>;
  /** Parallel entry masks taxpayer identifiers in tab metadata; other payment screens preserve their existing labels. */
  maskTaxpayerTin?: boolean;
  /** Keep original paid amounts when a Pay Again draft reselects a required year. */
  preserveSourcePaymentAmounts?: boolean;
  onChange: (lines: OtherTaxAllocation[]) => void;
  error?: string;
  summary?: React.ReactNode;
  /** Use the fixed TaxPay service selection without duplicating the head editor. */
  serviceSelection?: React.ReactNode;
  /** Frozen All Tax Payments v3 labels without changing the shared composer. */
  unifiedV3?: boolean;
  /** New All Tax Payments v5 combines Return with other supported heads. */
  allowMixedReturn?: boolean;
  /** The current payment journey is account-owned. Walk-in never shows account suggestions. */
  showFrequentCategories?: boolean;
  /** Optional challan comments stay inside the editor scroll column. */
  remarks?: React.ReactNode;
  focusRequest?: { lineId: string; requestId: number } | null;
  /** Optional editor focus sync for the original payment calculation. */
  onFocusLine?: (lineId: string) => void;
  /** Approved calculation treatment applies only to Facilitate another taxpayer. */
  originalFacilitation?: boolean;
};

export function OtherTaxBatchComposer({ language, taxpayers, lines, suggestionTaxpayerIds, maskTaxpayerTin = false, preserveSourcePaymentAmounts = false, onChange, error, summary, serviceSelection, unifiedV3 = false, allowMixedReturn = false, showFrequentCategories = false, remarks, focusRequest, onFocusLine, originalFacilitation = false }: Props) {
  const bn = language === 'bn';
  const tx = (en: string, bangla: string) => bn ? bangla : en;
  const { previewAccount } = useTaxState();
  const { user } = useAccountIdentity();
  const disconnectedDemoMode = disconnectedDemoModeEnabled();
  const activeSession = activePreviewSession();
  const disconnectedPreviewId = disconnectedDemoMode && !user?.id && previewAccount?.id &&
    activeSession?.profileId === previewAccount.id ? previewAccount.id : null;
  const disconnectedSessionIdentity = disconnectedPreviewId && activeSession
    ? disconnectedPreviewId + '|' + activeSession.paymentSessionId + '|' + activeSession.capability : '';
  // Partition history by the active account, never by a recipient TIN. The
  // disconnected store is used only for an explicitly matching preview session.
  const ownerKey = disconnectedDemoMode
    ? disconnectedPreviewId ? paymentDraftOwnerScope({kind:'preview',profileId:disconnectedPreviewId}) : ''
    : user?.id ? paymentDraftOwnerScope({kind:'authenticated',userId:user.id})
      : previewAccount?.id && activeSession?.profileId === previewAccount.id
        ? paymentDraftOwnerScope({kind:'preview',profileId:previewAccount.id}) : '';
  const [categoryHistory, setCategoryHistory] = useState<CategoryHistory>({ status: 'signed-out', ownerKey: '', heads: [] });
  const [historyReloadCount, setHistoryReloadCount] = useState(0);
  useEffect(() => {
    if (!allowMixedReturn || !showFrequentCategories || !ownerKey) return;
    const handleHistoryRefresh = () => setHistoryReloadCount(count => count + 1);
    window.addEventListener('taxpay:story-payments-recovered', handleHistoryRefresh);
    return () => window.removeEventListener('taxpay:story-payments-recovered', handleHistoryRefresh);
  }, [allowMixedReturn, showFrequentCategories, ownerKey]);
  useEffect(() => {
    // Even a signed-in user who intentionally selected Walk-in must not
    // request account history or see personalized categories here.
    if (!allowMixedReturn || !showFrequentCategories || !ownerKey) {
      setCategoryHistory({ status: 'signed-out', ownerKey: '', heads: [] });
      return;
    }
    let current = true;
    setCategoryHistory({ status: 'loading', ownerKey, heads: [] });
    fetchFrequentTaxCategoryHeads({
      disconnectedDemoMode,
      disconnectedPreviewId,
      disconnectedSessionIdentity,
      userId: user?.id,
      previewAccountId: previewAccount?.id,
    })
      .then(heads => {
        if (!current) return;
        setCategoryHistory({ status: 'ready', ownerKey, heads });
      })
      .catch(() => { if (current) setCategoryHistory({ status: 'unavailable', ownerKey, heads: [] }); });
    return () => { current = false; };
  }, [allowMixedReturn, showFrequentCategories, ownerKey, previewAccount?.id, user?.id,
      disconnectedDemoMode, disconnectedPreviewId, disconnectedSessionIdentity, historyReloadCount]);
  const [query, setQuery] = useState('');
  // The existing head editor is the category list. Do not add a second directory
  // or hide the approved checkbox/year/amount controls behind View heads.
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [allocationLimitError, setAllocationLimitError] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selectionMenuRef = useRef<HTMLDetailsElement>(null);
  const lastFocusRequest = useRef<number>(0);
  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!selectionMenuRef.current?.contains(event.target as Node)) selectionMenuRef.current?.removeAttribute('open');
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, []);
  const [activeTaxpayer, setActiveTaxpayer] = useState('primary');
  const activeId = taxpayers.some(person => person.id === activeTaxpayer)
    ? activeTaxpayer : taxpayers[0]?.id;
  const activeLines = lines.filter(line => line.taxpayerId === activeId);
  useEffect(() => {
    if (!allowMixedReturn || !activeCategory || query.trim()) return;
    const details = Array.from(rootRef.current?.querySelectorAll<HTMLDetailsElement>('[data-head-group]') ?? [])
      .find(node => node.getAttribute('data-head-group') === activeCategory);
    if (!details) return;
    details.open = true;
    details.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    details.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true });
  }, [activeCategory, allowMixedReturn, query]);
  const selectableGroups = allowMixedReturn && returnHead
    ? [{ name: 'Tax with Return', rows: [returnHead] }, ...grouped]
    : grouped;
  const headEligible = (headId: number) => isOtherTaxHeadEligible(headId) ||
    (allowMixedReturn && Boolean(returnHead) && headId === RETURN_HEAD_ID);
  const eligibleLine = (line: OtherTaxAllocation) => headEligible(line.headId);
  const search = query.trim().toLocaleLowerCase();
  // Shortcuts navigate to the original editor; they do not select a head,
  // add a line, copy an amount, modify a draft or mutate Pay Again state.
  const frequentHeads = categoryHistory.heads.flatMap(({headId:id,lastUsedAt}) => {
    const group = selectableGroups.find(item => item.rows.some(head => head.id === id));
    const head = group?.rows.find(item => item.id === id);
    return head && headEligible(id) ? [{id,code:head.codeEn,description:bn?head.bn||head.en:head.en,lastUsedAt}] : [];
  });
  const openFrequentHead = (id: number) => {
    const row = rootRef.current?.querySelector<HTMLElement>(`[data-head-row="${id}"]`);
    const group = row?.closest('details');
    if (!row || !group) return;
    group.open = true;
    row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    row.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus({ preventScroll: true });
  };
  const count = selectableGroups.reduce((n, group) => n + (maskTaxpayerTin
    ? group.rows.filter(head => headEligible(head.id)).length
    : group.rows.length), 0);
  const usedTotal = otherTaxAllocationTotal(lines);
  const isIncomplete = (line: OtherTaxAllocation) =>
    otherTaxAllocationAmount(line) === null || !eligibleLine(line) ||
    !OTHER_TAX_YEARS.some(year => year === line.assessmentYear);
  const invalidLines = error ? lines.filter(isIncomplete) : [];
  const firstInvalid = invalidLines[0];
  const firstMissingTaxpayer = error ? taxpayers.find(person => !lines.some(line => line.taxpayerId === person.id)) : undefined;

  useEffect(() => {
    if (!error) return;
    setQuery('');
    const target = firstInvalid?.taxpayerId ?? firstMissingTaxpayer?.id;
    if (target && target !== activeId) {
      setActiveTaxpayer(target);
      return;
    }
    if (allowMixedReturn && firstInvalid) {
      const groupName = selectableGroups.find(group => group.rows.some(head => head.id === firstInvalid.headId))?.name;
      if (groupName && activeCategory !== groupName) {
        setActiveCategory(groupName);
        return;
      }
    }
    rootRef.current?.querySelectorAll<HTMLDetailsElement>('[data-head-group]').forEach(group => {
      if (group.querySelector('[data-invalid="true"]')) group.open = true;
    });
  }, [error, activeId, firstInvalid?.id, firstInvalid?.headId, firstMissingTaxpayer?.id, query, allowMixedReturn]);

  // Summary lines link back to the exact taxpayer, payment head and year.
  useEffect(() => {
    if (!focusRequest || lastFocusRequest.current === focusRequest.requestId) return;
    const selected = lines.find(line => line.id === focusRequest.lineId);
    if (!selected) return;
    if (activeId !== selected.taxpayerId) {
      setActiveTaxpayer(selected.taxpayerId);
      return;
    }
    if (query) {
      setQuery('');
      return;
    }
    if (allowMixedReturn) {
      const groupName = selectableGroups.find(group => group.rows.some(head => head.id === selected.headId))?.name;
      if (groupName && activeCategory !== groupName) {
        setActiveCategory(groupName);
        return;
      }
    }
    const row = rootRef.current?.querySelector<HTMLElement>(`[data-head-row="${selected.headId}"]`);
    const group = row?.closest('details');
    if (group) group.open = true;
    lastFocusRequest.current = focusRequest.requestId;
    const input = rootRef.current?.querySelector<HTMLInputElement>(`#other-tax-amount-${selected.id}`);
    input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input?.focus({ preventScroll: true });
  }, [focusRequest, activeId, query, lines, allowMixedReturn, activeCategory]);

  const defaultYear = '2026-27';
  const suggestedFor = (taxpayerId: string, headId: number, year: string) =>
    paymentAmountSuggestionFor(
      suggestionTaxpayerIds?.[taxpayerId] ?? null,
      liability.find(head => head.id === headId)?.grpEn,
      year,
      headId,
    );
  const newLine = (headId: number, assessmentYear = defaultYear): OtherTaxAllocation => ({
    id: crypto.randomUUID(), taxpayerId: activeId!, headId, assessmentYear,
    amount: suggestedFor(activeId!, headId, assessmentYear)?.amount ?? '',
  });
  const visibleEligible = selectableGroups.flatMap(group => group.rows).filter(head =>
    headEligible(head.id) &&
    (!search || [head.codeEn, head.en, head.bn || '', head.grpEn, head.grpBn].join(' ').toLocaleLowerCase().includes(search)));
  // Do not silently truncate Select All or let the UI exceed SQL's hard limit.
  const applyLines = (candidate: OtherTaxAllocation[]) => {
    if (!fitsCombinedAllocationCapacity(candidate.length)) {
      setAllocationLimitError(true);
      return;
    }
    setAllocationLimitError(false);
    onChange(candidate);
  };
  const selectAll = () => {
    if (!activeId) return;
    const additions = visibleEligible.filter(head => !activeLines.some(line => line.headId === head.id))
      .map(head => head.id === RETURN_HEAD_ID ? { ...newLine(head.id), amount: '' } : newLine(head.id));
    if (additions.length) applyLines([...lines, ...additions]);
  };
  const unselectAll = () => {
    if (activeId && activeLines.length) applyLines(lines.filter(line => line.taxpayerId !== activeId));
  };
  // A head may be selected once per assessment year for each taxpayer.
  const toggleHead = (headId: number, checked: boolean) => {
    if (!activeId || !headEligible(headId)) return;
    if (!checked) applyLines(lines.filter(line => !(line.taxpayerId === activeId && line.headId === headId)));
    else if (!activeLines.some(line => line.headId === headId)) applyLines([...lines,
      headId === RETURN_HEAD_ID ? { ...newLine(headId), amount: '' } : newLine(headId)]);
  };
  const addYear = (headId: number) => {
    const chosen = new Set(activeLines.filter(line => line.headId === headId).map(line => line.assessmentYear));
    const year = OTHER_TAX_YEARS.find(candidate => !chosen.has(candidate));
    if (activeId && year && headId !== RETURN_HEAD_ID && isOtherTaxHeadEligible(headId)) applyLines([...lines, newLine(headId, year)]);
  };
  const edit = (id: string, update: Partial<OtherTaxAllocation>) => {
    const current = lines.find(line => line.id === id);
    if (!current) return;
    if (update.assessmentYear && lines.some(line => line.id !== id && line.taxpayerId === current.taxpayerId &&
      line.headId === current.headId && line.assessmentYear === update.assessmentYear)) return;
    // A User1 example amount is tied to one year; other taxpayers keep manual values.
    const nextSuggestion = update.assessmentYear
      ? suggestedFor(current.taxpayerId, current.headId, update.assessmentYear) : null;
    const amount = update.amount ?? (update.assessmentYear && !preserveSourcePaymentAmounts && suggestionTaxpayerIds?.[current.taxpayerId] === 'user1'
      ? nextSuggestion?.amount ?? '' : current.amount);
    applyLines(lines.map(line => line.id === id ? { ...line, ...update, amount } : line));
  };

  return (
    <div ref={rootRef} className={allowMixedReturn ? "payment-form-layout payment-flow-embedded__payment other-tax-batch-panel other-tax-batch-panel--unified-v5" : "payment-form-layout payment-flow-embedded__payment other-tax-batch-panel"} data-testid="other-tax-batch"
      data-original-facilitation={originalFacilitation ? "true" : undefined}>
      <div className="payment-form-layout__sections">
        {serviceSelection}
        <section className={error ? "payment-form-section payment-form-section--static other-tax-section--invalid" : "payment-form-section payment-form-section--static"}>
          <div className="payment-form-section__heading">
            <div className="payment-form-section__heading-copy">
              <h2>{taxpayers.length > 1 || allowMixedReturn ? tx('Paying tax for', 'যার কর পরিশোধ করছেন') : tx('Choose payment heads', 'পরিশোধের খাত নির্বাচন করুন')}</h2>
            </div>
          </div>
          <div className="payment-form-section__body space-y-4">
            {(taxpayers.length > 1 || allowMixedReturn) && (
              <OtherTaxTaxpayerTabs
                language={language}
                taxpayers={taxpayers}
                lines={lines}
                activeId={activeId}
                invalidLines={invalidLines}
                firstInvalid={firstInvalid}
                firstMissingTaxpayer={firstMissingTaxpayer}
                maskTaxpayerTin={maskTaxpayerTin}
                onSelectTaxpayer={setActiveTaxpayer}
              />
            )}
            {!allowMixedReturn && taxpayers.length > 1 && <div className="other-tax-head-section__heading">
              <h2>{tx('Choose payment heads', 'পরিশোধের খাত নির্বাচন করুন')}</h2>
            </div>}
            {error && <p className="other-tax-error-heading">{tx('Review highlighted entries', 'চিহ্নিত তথ্য সংশোধন করুন')}</p>}
            {allowMixedReturn && <h3 className="unified-v5-row-heading">{tx('Search and select','খুঁজুন ও নির্বাচন করুন')}</h3>}
             <div className="other-tax-head-tools">
              <label htmlFor="other-tax-head-filter" className="other-tax-head-tools__label sr-only">
                {tx('Find a payment head', 'পরিশোধের খাত খুঁজুন')}
              </label>
              <div className="other-tax-head-tools__row">
                <div className="other-tax-head-tools__search">
                  <Search size={17} aria-hidden="true" className="text-taxpay-primary shrink-0" />
                  <UiInput id="other-tax-head-filter" type="search" value={query}
                    onChange={event => setQuery(event.target.value)}
                    placeholder={tx('Search name or code — e.g. 68A, motor car', 'নাম বা কোড দিয়ে খুঁজুন — যেমন 68A')}
                    className="!min-h-0 !border-0 !bg-transparent !p-0 w-full min-w-0 !text-sm outline-none focus-visible:!outline-none" />
                </div>
                <details ref={selectionMenuRef} className="other-tax-selection-menu" data-testid="other-tax-selection-menu"
                  onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); selectionMenuRef.current?.removeAttribute('open'); } }}>
                  <summary aria-label={tx('Selection actions', 'খাত নির্বাচনের ব্যবস্থা')}>
                    <ListChecks size={17} aria-hidden="true" />
                    <span>{unifiedV3 ? tx('Select', 'নির্বাচন') : tx('Bulk actions', 'একসাথে নির্বাচন')}</span>
                    <ChevronDown size={16} aria-hidden="true" className="other-tax-selection-menu__chevron" />
                  </summary>
                  <div className="other-tax-selection-menu__panel" role="group" aria-label={tx('Payment head selection actions', 'পরিশোধের খাত নির্বাচনের ব্যবস্থা')}>
                    <UiButton variant="quiet" onClick={() => { selectAll(); selectionMenuRef.current?.removeAttribute('open'); }}
                      disabled={!visibleEligible.some(head => !activeLines.some(line => line.headId === head.id))}>
                      {search ? tx('Select all matching', 'মিল থাকা সব নির্বাচন করুন') : tx('Select all', 'সব নির্বাচন করুন')}
                    </UiButton>
                    {(!originalFacilitation || unifiedV3) && <UiButton variant="quiet" onClick={() => { unselectAll(); selectionMenuRef.current?.removeAttribute('open'); }}
                      disabled={!activeLines.length}>
                      {tx('Clear selection', 'নির্বাচন বাতিল করুন')}
                    </UiButton>}
                  </div>
                </details>
                {originalFacilitation && !unifiedV3 && <UiButton variant="outline" className="other-tax-clear-selection"
                  disabled={!activeLines.length} onClick={unselectAll}>
                  {tx('Clear selected', 'নির্বাচন মুছুন')}
                </UiButton>}
              </div>
            </div>
            {allowMixedReturn && !search && showFrequentCategories && categoryHistory.ownerKey === ownerKey &&
              categoryHistory.status === 'loading' && (
                <section className="other-tax-category-shortcut-section" data-testid="frequent-category-loading">
                  <h3 className="other-tax-frequent-heading"><History size={16} aria-hidden="true"/>{tx('Frequently used','বেশি ব্যবহৃত')}</h3>
                  <p role="status" className="other-tax-frequent-loading">
                    {tx('Loading frequently used heads…', 'বেশি ব্যবহৃত খাত লোড হচ্ছে…')}
                  </p>
                </section>
              )}
            {allowMixedReturn && !search && showFrequentCategories && categoryHistory.ownerKey === ownerKey &&
              categoryHistory.status === 'ready' && frequentHeads.length > 0 && (
                <FrequentPaymentHeadShortcuts key={ownerKey} language={language} heads={frequentHeads} onOpen={openFrequentHead} />
              )}
            {allowMixedReturn && !search && showFrequentCategories && categoryHistory.ownerKey === ownerKey &&
              categoryHistory.status === 'unavailable' && (
                <section className="other-tax-category-shortcut-section" data-testid="frequent-category-unavailable">
                  <h3 className="other-tax-frequent-heading"><History size={16} aria-hidden="true"/>{tx('Frequently used','বেশি ব্যবহৃত')}</h3>
                  <div className="other-tax-frequent-unavailable-row">
                    <p role="status" className="other-tax-frequent-unavailable">
                      {tx('Payment history is temporarily unavailable, so frequently used heads cannot be displayed.',
                        'পেমেন্টের ইতিহাস সাময়িকভাবে পাওয়া যাচ্ছে না, তাই বেশি ব্যবহৃত খাত দেখানো যাচ্ছে না।')}
                    </p>
                    <UiButton variant="outline" className="other-tax-frequent-retry" data-testid="frequent-category-retry"
                      onClick={() => setHistoryReloadCount(count => count + 1)}>
                      {tx('Retry', 'আবার চেষ্টা করুন')}
                    </UiButton>
                  </div>
                </section>
              )}
             {allowMixedReturn && <h3 className="unified-v5-row-heading unified-v5-tax-head-heading">{tx('Tax head','করের খাত')}</h3>}
            <p className="other-tax-selection-status" role="status">
              {unifiedV3
                ? tx(new Set(activeLines.map(line => line.headId)).size + ' heads · ' + activeLines.length + ' years · ' + count + ' available payment heads',
                     new Set(activeLines.map(line => line.headId)).size + 'টি খাত · ' + activeLines.length + 'টি করবর্ষ · ' + count + 'টি করের খাত')
                : activeLines.length
                ? tx(new Set(activeLines.map(line => line.headId)).size + ' heads · ' + activeLines.length + ' assessment years selected',
                  new Set(activeLines.map(line => line.headId)).size + 'টি খাত · ' + activeLines.length + 'টি করবর্ষ নির্বাচিত')
                : tx(count + ' payment heads available', count + 'টি করের খাত উপলব্ধ')}
            </p>
            {allocationLimitError && <p className="payment-form-field-error" role="alert" data-testid="combined-allocation-capacity-error">
              {tx('This payment supports up to ' + MAX_COMBINED_ALLOCATIONS + ' beneficiary/head/year allocations. Remove some selections before adding more.',
                  'এই পেমেন্টে সর্বোচ্চ ' + MAX_COMBINED_ALLOCATIONS + 'টি করদাতা/খাত/করবর্ষ বণ্টন রাখা যাবে। নতুন খাত যোগ করতে কিছু নির্বাচন সরান।')}
            </p>}
            {error && <div className="other-tax-error-summary" role="alert" data-testid="other-tax-validation-summary">
              <strong>{tx('Check highlighted payment entries', 'চিহ্নিত পরিশোধের তথ্য পরীক্ষা করুন')}</strong>
              <p>{error}</p>
              {firstInvalid && <UiButton variant="outline" onClick={() => {
                setActiveTaxpayer(firstInvalid.taxpayerId);
                setQuery('');
              }}>{tx('Show first incomplete payment', 'প্রথম অসম্পূর্ণ পরিশোধ দেখুন')}</UiButton>}
            </div>}
            {allowMixedReturn && <h3 className="other-tax-category-heading">{tx('Choose a tax category', 'করের শ্রেণি নির্বাচন করুন')}</h3>}
            <div className="other-tax-catalogue-shell" data-testid={allowMixedReturn ? 'fixed-tax-categories' : undefined}>
              <div className={error ? 'rounded-lg border border-taxpay-error/70' : 'rounded-lg border border-taxpay-border'}
                data-testid="other-tax-head-catalogue">
              {selectableGroups.map(group => {
                const matched = group.rows.filter(head =>
                  !search || [head.codeEn, head.en, head.bn || '', head.grpEn, head.grpBn].join(' ').toLocaleLowerCase().includes(search));
                if (!matched.length) return null;
                const groupSelectedCount = group.rows.filter(head => activeLines.some(line => line.headId === head.id)).length;
                const groupErrors = invalidLines.filter(line => line.taxpayerId === activeId && group.rows.some(head => head.id === line.headId)).length;
                return <details key={group.name} open={search ? true : undefined}
                  data-testid={group.name === 'Tax with Return' ? 'unified-v5-return-group' : undefined}
                  className={groupErrors ? "group border-b border-taxpay-error/50 last:border-b-0 other-tax-group--invalid" : "group border-b border-taxpay-border last:border-b-0"} data-head-group={group.name} data-invalid={groupErrors ? "true" : undefined}>
                  <summary className="other-tax-category-trigger cursor-pointer px-3 py-3 bg-taxpay-surface-subtle text-sm font-semibold text-taxpay-dark focus-visible:outline-2 focus-visible:outline-taxpay-primary">
                    <span className="other-tax-category-trigger__name">{bn ? matched[0].grpBn : group.name}</span>
                    <span className="other-tax-category-trigger__count">{matched.length} {matched.length === 1 ? tx('head', 'খাত') : tx('heads', 'খাত')}</span>
                    {groupErrors > 0 && <span className="other-tax-category-trigger__error">{groupErrors} {tx('incomplete', 'অসম্পূর্ণ')}</span>}
                    {groupSelectedCount > 0 && <span className="other-tax-category-trigger__selected">
                      {groupSelectedCount} {tx('selected', 'নির্বাচিত')}
                    </span>}
                    <ChevronDown className="other-tax-category-trigger__chevron" size={18} aria-hidden="true" />
                  </summary>
                  <ul className="divide-y divide-taxpay-border list-none m-0 p-0">
                    {matched.map(head => (
                      <OtherTaxHeadRow
                        key={head.id}
                        language={language}
                        head={head}
                        blocked={!headEligible(head.id)}
                        headLines={activeLines.filter(line => line.headId === head.id)}
                        error={error}
                        allowMixedReturn={allowMixedReturn}
                        focusRequest={focusRequest}
                        isIncomplete={isIncomplete}
                        suggestedFor={suggestedFor}
                        onToggleHead={toggleHead}
                        onEditLine={edit}
                        onRemoveLine={lineId => applyLines(lines.filter(item => item.id !== lineId))}
                        onAddYear={addYear}
                        onFocusLine={onFocusLine}
                      />
                    ))}
                  </ul>
                </details>;
              })}
              {!selectableGroups.some(group => group.rows.some(head => !search ||
                [head.codeEn, head.en, head.bn || '', head.grpEn, head.grpBn].join(' ').toLocaleLowerCase().includes(search))) &&
                <p className="p-4 text-sm text-taxpay-muted">{tx('No matching payment head', 'কোনো খাত পাওয়া যায়নি')}</p>}
              </div>
            </div>
            {error && usedTotal === null && invalidLines.length === 0 && <p className="payment-form-field-error">{tx('Combined amount exceeds the supported limit. Reduce the amounts.', 'মোট পরিমাণ সীমার বেশি। পরিমাণ কমান।')}</p>}

          </div>
        </section>
        {remarks}
      </div>
      {summary}
    </div>
  );
}

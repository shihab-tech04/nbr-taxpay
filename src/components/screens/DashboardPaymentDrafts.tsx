import {TaxPayTransactionGrid,TransactionPartyCell,TransactionSummaryCell} from '../ui/TaxPayTransactionGrid';
import {
  TaxPayActiveFilterChips,
  TaxPayAssessmentYearFilter,
  TaxPayOfficeRegisterFilters,
  TaxPayOfficeRegisterToolbar,
  TaxPayTablePagination,
  TaxPayTableState,
} from '../ui/TaxPayDataTable';
import {TaxPayModal} from '../ui/TaxPayModal';
import {draftSummary} from '../../services/transactionDraftSummary';
import {formatCurrency} from '../../services/numberFormat';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { UiButton, UiSelect } from '../ui/Controls';
import { useAccountIdentity } from '../../services/accountIdentity';
import { useTaxState } from '../../services/taxState';
import { CATEGORY_LABELS } from '../../data/paymentHeads';
import {
  deletePaymentFormDraft, listPaymentFormDrafts,
  type PaymentFormDraft, type PaymentDraftActor, paymentDraftOwnerScope,
} from '../../services/accountPaymentFormDrafts';
import { assertResumablePaymentDraft } from './PaymentDraftEntryGate';
import { formatUiDateTime } from '../../utils/timeFormat';
import {
  collectAssessmentYearOptions,
  countActiveTableFilters,
  downloadTableCsv,
  paginateRows,
} from '../../utils/unifiedTableHelpers';

type Catalog = {
  ownerKey: string;
  generation: number;
  status: 'loading' | 'ready' | 'error';
  rows: PaymentFormDraft[];
};

/** Reuse the original account-owned SQL drafts and the existing payment modal.
 * No separate draft storage, routes, or restore implementation is introduced.
 */
export const DashboardPaymentDrafts: React.FC<{
  language: 'en' | 'bn';
  onResume: (draft: PaymentFormDraft) => void;
  onCountChange?: (count: number | null) => void;
  onStartPayment?: () => void;
}> = ({ language, onResume, onCountChange, onStartPayment }) => {
  const { user, loading: authLoading } = useAccountIdentity();
  const { previewAccount, isPaymentServiceChoiceOpen } = useTaxState();
  const actor: PaymentDraftActor | null = user
    ? { kind: 'authenticated', userId: user.id }
    : previewAccount ? { kind: 'preview', profileId: previewAccount.id } : null;
  const ownerKey = paymentDraftOwnerScope(actor);
  // SQL readback can finish after sign-out, account switching or unmount.
  // Bind each action to the owner active at the time it started.
  const latestOwner = useRef({key:ownerKey,generation:0});
  // Owner strings may cycle A -> B -> A while an earlier fetch is pending.
  // A generation also protects retry and delete callbacks without an effect guard.
  if(latestOwner.current.key!==ownerKey)
    latestOwner.current={key:ownerKey,generation:latestOwner.current.generation+1};
  const requestGeneration=latestOwner.current.generation;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const sameOwner = () => mounted.current &&
    latestOwner.current.key===ownerKey &&
    latestOwner.current.generation===requestGeneration;
  const [catalog, setCatalog] = useState<Catalog>({ ownerKey: '', generation: -1, status: 'loading', rows: [] });
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewedDraft,setViewedDraft]=useState<{owner:string;generation:number;id:string}|null>(null);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => bn ? bangla : en;

  useEffect(() => {
    let active = true;
    // Re-query on modal close to include newly saved, updated or settled drafts.
    if (isPaymentServiceChoiceOpen) return () => { active = false; };
    // Preserve the rendered cards while the dialog opens and during its close refresh.
    // Clear old rows immediately only when the account owner changes.
    setCatalog(previous => previous.ownerKey === ownerKey &&
      previous.generation === requestGeneration && previous.status === 'ready'
      ? previous : { ownerKey, generation: requestGeneration, status: 'loading', rows: [] });
    setPendingDelete(null);
    setBusyId(null);
    setError(null);
    if (!actor || authLoading) return () => { active = false; };
    void listPaymentFormDrafts(actor).then(rows => {
      if (active && sameOwner()) setCatalog({ ownerKey, generation: requestGeneration, status: 'ready', rows });
    }).catch(() => {
      if (active && sameOwner()) setCatalog({ ownerKey, generation: requestGeneration, status: 'error', rows: [] });
    });
    return () => { active = false; };
    // Recheck only on identity or modal lifecycle changes, not ordinary rerenders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey, requestGeneration, authLoading, isPaymentServiceChoiceOpen]);

  // The Overview quick link is shown only when this account owns saved drafts.
  // Reuse the already loaded catalog: never duplicate SQL reads or share owners.
  useEffect(() => {
    onCountChange?.(catalog.ownerKey === ownerKey && catalog.generation === requestGeneration && catalog.status === 'ready' ? catalog.rows.length : null);
  }, [catalog.ownerKey, catalog.generation, catalog.status, catalog.rows.length, ownerKey, requestGeneration, onCountChange]);

  const catalogOwnerChanged = catalog.ownerKey !== ownerKey || catalog.generation !== requestGeneration;
  const catalogOwnerMatches = !catalogOwnerChanged;
  const availableYears = useMemo(
    () => collectAssessmentYearOptions(
      catalogOwnerMatches ? catalog.rows.flatMap((row) => draftSummary(row, language).years) : [],
    ),
    [catalog.rows, catalogOwnerMatches, language],
  );
  const availableServices = useMemo(
    () => [...new Set(catalogOwnerMatches ? catalog.rows.map((row) => row.service) : [])],
    [catalog.rows, catalogOwnerMatches],
  );
  const filteredRows = useMemo(() => {
    if (!catalogOwnerMatches) return [];
    const needle = search.trim().toLowerCase();
    return catalog.rows.filter((draft) => {
      const summary = draftSummary(draft, language);
      if (yearFilter !== 'all' && !summary.years.includes(yearFilter)) return false;
      if (serviceFilter !== 'all' && draft.service !== serviceFilter) return false;
      if (!needle) return true;
      const haystack = [
        draft.id,
        CATEGORY_LABELS[draft.service]?.[language] ?? draft.service,
        ...summary.heads,
        ...summary.years,
        ...summary.payer.map((p) => `${p.name} ${p.tin ?? ''}`),
        ...summary.recipients.map((p) => `${p.name} ${p.tin ?? ''}`),
      ].join(' ').toLowerCase();
      return haystack.includes(needle);
    });
  }, [catalog.rows, catalogOwnerMatches, language, search, serviceFilter, yearFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, yearFilter, serviceFilter, perPage, ownerKey]);

  const statusPanel = (message: string, busy = false) => <section id="dashboard-payment-drafts" tabIndex={-1}
    data-testid="dashboard-payment-drafts" aria-labelledby="dashboard-payment-drafts-title"
    aria-busy={busy ? 'true' : undefined}
    className="taxpay-office-register-frame">
    <TaxPayOfficeRegisterToolbar
      id="dashboard-payment-drafts-title"
      language={language}
      title={tr('Saved payment drafts', 'সংরক্ষিত পেমেন্ট খসড়া')}
      count={0}
      total={0}
      countLabel={tr('records', 'রেকর্ড')}
      downloadDisabled
    />
    <TaxPayTableState>{message}</TaxPayTableState>
  </section>;

  // Keep the selected Follow-ups panel useful while identity loads or changes.
  // Never show a previous owner's rows, and never leave an empty tab.
  if (authLoading) return statusPanel(tr('Loading saved payment drafts…', 'সংরক্ষিত পেমেন্ট খসড়া লোড হচ্ছে…'), true);
  if (!actor) return statusPanel(tr('Log in to view this account’s saved drafts.', 'এই অ্যাকাউন্টের সংরক্ষিত খসড়া দেখতে লগইন করুন।'));
  if (!catalogOwnerMatches && catalog.status !== 'loading')
    return statusPanel(tr('Loading saved payment drafts…', 'সংরক্ষিত পেমেন্ট খসড়া লোড হচ্ছে…'), true);

  const retry = () => {
    if (busyId) return;
    setCatalog({ ownerKey, generation: requestGeneration, status: 'loading', rows: [] });
    setError(null);
    void listPaymentFormDrafts(actor).then(rows => {
      if (sameOwner()) setCatalog(previous => previous.ownerKey === ownerKey && previous.generation === requestGeneration
        ? { ownerKey, generation: requestGeneration, status: 'ready', rows } : previous);
    }).catch(() => {
      if (sameOwner()) setCatalog(previous => previous.ownerKey === ownerKey && previous.generation === requestGeneration
        ? { ownerKey, generation: requestGeneration, status: 'error', rows: [] } : previous);
    });
  };

  const resume = async (draft: PaymentFormDraft) => {
    if (busyId) return;
    setBusyId(draft.id); setError(null); setPendingDelete(null);
    try {
      const current = (await listPaymentFormDrafts(actor)).find(item => item.id === draft.id);
      if (!sameOwner()) return;
      if (!current) throw new Error(tr('This draft is no longer available. Refresh your drafts.', 'এই খসড়াটি আর পাওয়া যাচ্ছে না। খসড়াগুলো নতুন করে লোড করুন।'));
      assertResumablePaymentDraft(current, language);
      if (sameOwner()) {setViewedDraft(null);onResume(current);}
    } catch (reason) {
      if (sameOwner()) setError(reason instanceof Error ? reason.message : tr('Draft could not be opened.', 'খসড়া খোলা যায়নি।'));
    } finally { if (sameOwner()) setBusyId(null); }
  };

  const remove = async (draft: PaymentFormDraft) => {
    if (busyId) return;
    if (pendingDelete !== draft.id) { setPendingDelete(draft.id); return; }
    setBusyId(draft.id); setError(null);
    try {
      // SQL enforces owner and revision; a changed draft is not silently deleted.
      await deletePaymentFormDraft(actor, draft);
      if (!sameOwner()) return;
      setCatalog(previous => previous.ownerKey === ownerKey && previous.generation === requestGeneration
        ? { ...previous, rows: previous.rows.filter(item => item.id !== draft.id) }
        : previous);
      setPendingDelete(null);setViewedDraft(null);
    } catch (reason) {
      if (sameOwner()) {
        setError(reason instanceof Error ? reason.message : tr('Draft could not be deleted.', 'খসড়া মুছে ফেলা যায়নি।'));
        setPendingDelete(null);
      }
    } finally { if (sameOwner()) setBusyId(null); }
  };

  const loading = !catalogOwnerMatches || catalog.status === 'loading';
  const viewed=catalogOwnerMatches&&viewedDraft?.owner===ownerKey&&viewedDraft.generation===requestGeneration?catalog.rows.find(row=>row.id===viewedDraft.id):undefined;
  const draftDate=(value:string)=>formatUiDateTime(value,language,{fallback:tr('Not recorded','তথ্য নেই')});
  const activeFilterCount = countActiveTableFilters([yearFilter, serviceFilter]);
  const paged = paginateRows(filteredRows, page, perPage);
  const exportDraftsCsv = () => {
    const headers = [
      tr('Draft ID', 'খসড়া আইডি'),
      tr('Service', 'সেবা'),
      tr('Payment heads', 'পেমেন্ট খাত'),
      tr('Assessment year', 'করবর্ষ'),
      tr('Last saved', 'সর্বশেষ সংরক্ষণ'),
      tr('Estimated amount', 'আনুমানিক পরিমাণ'),
    ];
    const rows = filteredRows.map((draft) => {
      const summary = draftSummary(draft, language);
      return [
        draft.id,
        CATEGORY_LABELS[draft.service]?.[language] ?? draft.service,
        summary.heads.join('; '),
        summary.years.join('; '),
        draftDate(draft.updated_at),
        summary.amountMinor === null ? '' : (Number(summary.amountMinor) / 100).toFixed(2),
      ];
    });
    downloadTableCsv('saved-payment-drafts.csv', headers, rows);
  };

  return <section id="dashboard-payment-drafts" tabIndex={-1} data-testid="dashboard-payment-drafts" aria-labelledby="dashboard-payment-drafts-title"
    className="taxpay-office-register-frame">
    <TaxPayOfficeRegisterToolbar
      id="dashboard-payment-drafts-title"
      language={language}
      title={tr('Saved payment drafts', 'সংরক্ষিত পেমেন্ট খসড়া')}
      description={tr('Saved drafts from all assessment years.', 'সব করবর্ষের সংরক্ষিত খসড়া।')}
      count={!loading && catalog.status === 'ready' ? filteredRows.length : 0}
      total={!loading && catalog.status === 'ready' ? catalog.rows.length : 0}
      countLabel={tr('records', 'রেকর্ড')}
      searchValue={search}
      onSearchChange={setSearch}
      searchLabel={tr('Search saved payment drafts', 'সংরক্ষিত পেমেন্ট খসড়া খুঁজুন')}
      searchPlaceholder={tr('Search head, taxpayer, year…', 'খাত, করদাতা, করবর্ষ খুঁজুন…')}
      filtersOpen={filtersOpen}
      onToggleFilters={() => setFiltersOpen((open) => !open)}
      filterLabel={tr('Filter', 'ফিল্টার')}
      activeFilterCount={activeFilterCount}
      onDownload={exportDraftsCsv}
      downloadLabel={tr('Download saved drafts CSV', 'সংরক্ষিত খসড়া CSV ডাউনলোড')}
      downloadDisabled={loading || catalog.status !== 'ready' || filteredRows.length === 0}
      actions={!loading ? <UiButton type="button" variant="quiet" onClick={retry} disabled={Boolean(busyId)}
        className="px-3 py-2 text-sm font-semibold">
        <RefreshCw size={16} aria-hidden="true" />{tr('Refresh', 'নতুন করে লোড')}
      </UiButton> : undefined}
    />
    <TaxPayOfficeRegisterFilters open={filtersOpen}>
      <TaxPayAssessmentYearFilter
        language={language}
        value={yearFilter}
        options={availableYears}
        onChange={setYearFilter}
      />
      <label className="taxpayer-transaction-filter">
        <span>{tr('Service', 'সেবা')}</span>
        <UiSelect
          aria-label={tr('Filter drafts by service', 'সেবা অনুযায়ী খসড়া ফিল্টার')}
          value={serviceFilter}
          onChange={(e) => setServiceFilter(e.target.value)}
        >
          <option value="all">{tr('All services', 'সব সেবা')}</option>
          {availableServices.map((service) => (
            <option key={service} value={service}>
              {CATEGORY_LABELS[service]?.[language] ?? service}
            </option>
          ))}
        </UiSelect>
      </label>
    </TaxPayOfficeRegisterFilters>
    <TaxPayActiveFilterChips
      language={language}
      clearLabel={tr('Clear all', 'সব মুছুন')}
      onClear={() => { setSearch(''); setYearFilter('all'); setServiceFilter('all'); }}
      filters={[
        ...(search.trim() ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + search.trim(), onRemove: () => setSearch('') }] : []),
        ...(yearFilter !== 'all' ? [{ key: 'year', label: tr('Assessment year: ', 'করবর্ষ: ') + yearFilter, onRemove: () => setYearFilter('all') }] : []),
        ...(serviceFilter !== 'all' ? [{ key: 'service', label: tr('Service: ', 'সেবা: ') + (CATEGORY_LABELS[serviceFilter]?.[language] ?? serviceFilter), onRemove: () => setServiceFilter('all') }] : []),
      ]}
    />
    {loading ? <TaxPayTableState>{tr('Loading saved drafts…', 'সংরক্ষিত খসড়া লোড হচ্ছে…')}</TaxPayTableState>
      : catalog.status === 'error' ? <TaxPayTableState tone="error" title={tr('Drafts could not be loaded. Try again.', 'খসড়াগুলো লোড করা যায়নি। আবার চেষ্টা করুন।')} />
      : catalog.rows.length === 0 ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-taxpay-border bg-white p-4" data-testid="dashboard-drafts-empty">
        <p className="text-sm text-taxpay-muted">{tr('No saved payment drafts yet. Start a payment and select Save Draft to continue later.','এখনো কোনো পেমেন্ট খসড়া নেই। পেমেন্ট শুরু করে খসড়া সংরক্ষণ করলে পরে আবার চালু করতে পারবেন।')}</p>
        {onStartPayment && <UiButton type="button" variant="outline" onClick={onStartPayment}
          className="text-sm">
          {tr('Start a payment','পেমেন্ট শুরু করুন')} <ArrowRight size={15} className="ml-1 inline" aria-hidden="true"/>
        </UiButton>}
      </div>
      : filteredRows.length === 0 ? <TaxPayTableState>{tr('No saved drafts match these filters.', 'এই ফিল্টারে কোনো সংরক্ষিত খসড়া পাওয়া যায়নি।')}</TaxPayTableState>
      : <>
        <TaxPayTransactionGrid language={language} rows={paged.rows} getRowKey={draft=>draft.id}
          ariaLabel={tr('Saved payment drafts','সংরক্ষিত পেমেন্ট খসড়া')} testId="dashboard-draft-table" mobileTestId="dashboard-draft-cards"
          onViewRow={draft=>{if(!busyId&&sameOwner()){setPendingDelete(null);setViewedDraft({owner:ownerKey,generation:requestGeneration,id:draft.id});}}}
          cells={{
            head:draft=><div data-draft-id={draft.id}><TransactionSummaryCell language={language} values={draftSummary(draft,language).heads}/></div>,
            date:draft=><div className="space-y-0.5"><TransactionSummaryCell language={language} values={draftSummary(draft,language).years}/><time dateTime={draft.updated_at} className="block text-sm text-taxpay-muted">{draftDate(draft.updated_at)}</time></div>,
            by:draft=><TransactionPartyCell language={language} parties={draftSummary(draft,language).payer}/>,
            for:draft=><TransactionPartyCell language={language} parties={draftSummary(draft,language).recipients}/>,
            status:()=> <p className="font-normal text-taxpay-muted">{tr('Draft','খসড়া')}</p>,
            amount:draft=><div><p className="font-semibold tabular-nums">{draftSummary(draft,language).amountMinor===null?'—':formatCurrency(Number(draftSummary(draft,language).amountMinor)/100,language)}</p><p className="text-sm text-taxpay-muted">{tr('Not paid','পরিশোধ নয়')}</p></div>
          }}/>
        <TaxPayTablePagination
          language={language}
          page={paged.page}
          perPage={perPage}
          total={filteredRows.length}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
        />
      </>}
    {viewed&&<TaxPayModal title={tr('Saved payment draft','সংরক্ষিত পেমেন্ট খসড়া')}
      onClose={()=>{if(!busyId){setViewedDraft(null);setPendingDelete(null);}}}
      footer={<div className="flex flex-wrap justify-end gap-2">
        <UiButton type="button" variant="outline" disabled={Boolean(busyId)} onClick={()=>void resume(viewed)}
          className="border-taxpay-primary">
          {busyId===viewed.id?tr('Opening…','খোলা হচ্ছে…'):tr('Continue','চালিয়ে যান')}
        </UiButton>
        {pendingDelete===viewed.id?<><UiButton type="button" variant="outline" disabled={Boolean(busyId)} onClick={()=>void remove(viewed)}
          className="border-taxpay-error px-3 font-semibold text-taxpay-error hover:bg-taxpay-error/10">{tr('Confirm delete','মুছে ফেলা নিশ্চিত করুন')}</UiButton>
          <UiButton type="button" variant="quiet" disabled={Boolean(busyId)} onClick={()=>setPendingDelete(null)} className="px-3 text-taxpay-text">{tr('Cancel','বাতিল')}</UiButton></>:<UiButton type="button" variant="outline" disabled={Boolean(busyId)} onClick={()=>void remove(viewed)}
          className="px-3 text-taxpay-text">{tr('Delete','মুছুন')}</UiButton>}
      </div>}>
      <div className="space-y-3">
        <h3 className="font-semibold">{CATEGORY_LABELS[viewed.service]?.[language]??viewed.service}</h3>
        <p className="text-sm text-taxpay-muted">{tr('Last saved:','সর্বশেষ সংরক্ষণ:')} {draftDate(viewed.updated_at)}</p>
        <p className="text-sm">{tr('Payment heads','পেমেন্ট খাত')}: {draftSummary(viewed,language).heads.join(' · ')}</p>
        <p className="text-sm">{tr('Assessment year','করবর্ষ')}: {draftSummary(viewed,language).years.join(' · ')||'—'}</p>
        <p className="text-sm font-normal">{tr('Facilitated for','যার জন্য পরিশোধ')}</p>
        {draftSummary(viewed,language).recipients.map((party,index)=><TransactionPartyCell key={index} language={language} parties={[party]}/>)}
        <p className="text-sm text-taxpay-muted">{tr('Saved draft only — no payment or settlement has been confirmed.','শুধু সংরক্ষিত খসড়া — পরিশোধ বা নিষ্পত্তি নিশ্চিত হয়নি।')}</p>
        {error&&<p role="alert" className="text-sm text-taxpay-error">{error}</p>}
      </div>
    </TaxPayModal>}
    {error && <p role="alert" className="mt-3 text-sm text-taxpay-error">{error}</p>}
  </section>;
};

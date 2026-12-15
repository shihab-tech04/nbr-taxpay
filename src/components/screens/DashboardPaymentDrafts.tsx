import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { draftSummary } from '../../services/transactionDraftSummary';
import { formatCurrency } from '../../services/numberFormat';
import { UiButton } from '../ui/Controls';
import { SavedDraftCard } from '../ui/SavedDraftCard';
import {
  TaxPayAssessmentYearFilter,
  TaxPayTableState,
  TaxPayUnifiedTableSection,
} from '../ui/TaxPayDataTable';
import { useAccountIdentity } from '../../services/accountIdentity';
import { useTaxState } from '../../services/taxState';
import { CATEGORY_LABELS } from '../../data/paymentHeads';
import { SAVED_DRAFTS_COPY } from '../../locales/citizenCopy';
import {
  deletePaymentFormDraft,
  listPaymentFormDrafts,
  type PaymentFormDraft,
  type PaymentDraftActor,
  paymentDraftOwnerScope,
} from '../../services/accountPaymentFormDrafts';
import { assertResumablePaymentDraft } from './PaymentDraftEntryGate';
import { formatUiDateTime } from '../../utils/timeFormat';
import {
  collectAssessmentYearOptions,
  countActiveTableFilters,
  downloadTableCsv,
  normalizeAssessmentYearValue,
} from '../../utils/unifiedTableHelpers';

type Catalog = {
  ownerKey: string;
  generation: number;
  status: 'loading' | 'ready' | 'error';
  rows: PaymentFormDraft[];
};

/** Reuse the original account-owned SQL drafts and the existing payment modal.
 * Renders compact SavedDraftCard items inside the unified search/filter/download register.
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
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const copy = SAVED_DRAFTS_COPY[language];
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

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

  const summarizedRows = useMemo(
    () =>
      catalog.rows.map((draft) => {
        const summary = draftSummary(draft, language);
        const cardTitle =
          summary.heads.length > 0
            ? summary.heads.join(' · ')
            : (CATEGORY_LABELS[draft.service]?.[language] ?? draft.service);
        const normalizedYears = summary.years
          .map((year) => normalizeAssessmentYearValue(year))
          .filter(Boolean);
        const ayLabel = summary.years.length > 0 ? summary.years.join(', ') : undefined;
        const dateText = formatUiDateTime(draft.updated_at, language, { fallback: '—' });
        const amountText =
          summary.amountMinor === null
            ? null
            : formatCurrency(Number(summary.amountMinor) / 100, language);
        const namedRecipient = summary.recipients.find((p) => p.name && p.name !== '—');
        const recipientLabel = namedRecipient ? `${copy.forPrefix}: ${namedRecipient.name}` : null;
        return {
          draft,
          summary,
          cardTitle,
          normalizedYears,
          ayLabel,
          dateText,
          amountText,
          recipientLabel,
        };
      }),
    [catalog.rows, language, copy.forPrefix],
  );

  const availableYears = useMemo(
    () =>
      collectAssessmentYearOptions(
        summarizedRows.flatMap((item) => item.normalizedYears),
      ),
    [summarizedRows],
  );

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return summarizedRows.filter((item) => {
      if (yearFilter !== 'all' && !item.normalizedYears.includes(yearFilter)) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        item.cardTitle,
        item.ayLabel ?? '',
        item.recipientLabel ?? '',
        item.amountText ?? '',
        item.dateText,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [summarizedRows, searchQuery, yearFilter]);

  const activeFilterCount = countActiveTableFilters([yearFilter]);

  const exportDraftsCsv = () => {
    if (!filteredRows.length) return;
    downloadTableCsv(
      `Sohojkor_saved_drafts_${yearFilter}.csv`,
      [
        tr('Draft', 'খসড়া'),
        tr('Assessment year', 'করবর্ষ'),
        tr('Recipient', 'প্রাপক'),
        tr('Amount', 'পরিমাণ'),
        tr('Updated', 'হালনাগাদ'),
      ],
      filteredRows.map((item) => [
        item.cardTitle,
        item.ayLabel ?? '',
        item.recipientLabel ?? '',
        item.amountText ?? '',
        item.dateText,
      ]),
    );
  };

  const sectionHeader = (countText?: string) => (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 id="dashboard-payment-drafts-title" className="text-base font-semibold text-taxpay-text">
        {copy.title}{countText ? <span className="ml-1.5 font-normal text-taxpay-muted">{countText}</span> : null}
      </h3>
    </div>
  );

  const statusPanel = (message: string, busy = false) => (
    <section
      id="dashboard-payment-drafts"
      tabIndex={-1}
      data-testid="dashboard-payment-drafts"
      aria-labelledby="dashboard-payment-drafts-title"
      aria-busy={busy ? 'true' : undefined}
      className="rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5"
    >
      {sectionHeader()}
      <TaxPayTableState>{message}</TaxPayTableState>
    </section>
  );

  // Keep the selected Follow-ups panel useful while identity loads or changes.
  // Never show a previous owner's rows, and never leave an empty tab.
  if (authLoading) return statusPanel(copy.loading, true);
  if (!actor) return statusPanel(copy.loginRequired);
  if (!catalogOwnerMatches && catalog.status !== 'loading') return statusPanel(copy.loading, true);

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
      if (!current) throw new Error(copy.missingDraftError);
      assertResumablePaymentDraft(current, language);
      if (sameOwner()) onResume(current);
    } catch (reason) {
      if (sameOwner()) setError(reason instanceof Error ? reason.message : copy.openFailedError);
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
      setPendingDelete(null);
    } catch (reason) {
      if (sameOwner()) {
        setError(reason instanceof Error ? reason.message : copy.deleteFailedError);
        setPendingDelete(null);
      }
    } finally { if (sameOwner()) setBusyId(null); }
  };

  const loading = !catalogOwnerMatches || catalog.status === 'loading';

  return (
    <div
      id="dashboard-payment-drafts"
      tabIndex={-1}
      data-testid="dashboard-payment-drafts"
      className="rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5"
    >
      <TaxPayUnifiedTableSection
        id="dashboard-payment-drafts-title"
        language={language}
        title={copy.title}
        ariaLabel={copy.title}
        count={loading ? 0 : filteredRows.length}
        total={loading ? undefined : catalog.rows.length}
        countLabel={tr('drafts', 'খসড়া')}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={tr('Search saved drafts…', 'সংরক্ষিত খসড়া খুঁজুন…')}
        searchLabel={tr('Search saved drafts', 'সংরক্ষিত খসড়া খুঁজুন')}
        filterLabel={tr('Filters', 'ফিল্টার')}
        filtersOpen={filtersOpen}
        onToggleFilters={() => setFiltersOpen((open) => !open)}
        activeFilterCount={activeFilterCount}
        filters={
          <TaxPayAssessmentYearFilter
            id="dashboard-drafts-ay-filter"
            language={language}
            value={yearFilter}
            options={availableYears}
            onChange={setYearFilter}
          />
        }
        onDownload={exportDraftsCsv}
        downloadLabel={tr('Download CSV', 'CSV ডাউনলোড')}
        downloadDisabled={loading || filteredRows.length === 0}
        toolbarActions={
          !loading ? (
            <UiButton
              type="button"
              variant="quiet"
              onClick={retry}
              disabled={Boolean(busyId)}
              className="px-2.5 py-1.5 text-sm font-semibold"
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>{copy.refresh}</span>
            </UiButton>
          ) : undefined
        }
        clearFiltersLabel={tr('Clear all', 'সব ফিল্টার মুছুন')}
        onClearFilters={() => {
          setSearchQuery('');
          setYearFilter('all');
        }}
        activeFilters={[
          ...(searchQuery.trim()
            ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + searchQuery.trim(), onRemove: () => setSearchQuery('') }]
            : []),
          ...(yearFilter !== 'all'
            ? [{ key: 'year', label: tr('Assessment year: ', 'করবর্ষ: ') + yearFilter, onRemove: () => setYearFilter('all') }]
            : []),
        ]}
      >
        {loading ? (
          <TaxPayTableState>{copy.loading}</TaxPayTableState>
        ) : catalog.status === 'error' ? (
          <TaxPayTableState tone="error" title={copy.loadError} />
        ) : catalog.rows.length === 0 ? (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-taxpay-border bg-white p-4"
            data-testid="dashboard-drafts-empty"
          >
            <p className="text-sm text-taxpay-muted">{copy.emptyDescription}</p>
            {onStartPayment ? (
              <UiButton type="button" variant="outline" onClick={onStartPayment} className="text-sm">
                {copy.startPayment} <ArrowRight size={15} className="ml-1 inline" aria-hidden="true" />
              </UiButton>
            ) : null}
          </div>
        ) : filteredRows.length === 0 ? (
          <TaxPayTableState>
            {tr('No saved drafts match the selected filters.', 'নির্বাচিত ফিল্টারে কোনো সংরক্ষিত খসড়া পাওয়া যায়নি।')}
          </TaxPayTableState>
        ) : (
          <div data-testid="dashboard-draft-cards" className="grid gap-3">
            {filteredRows.map((item) => (
              <SavedDraftCard
                key={item.draft.id}
                draftId={item.draft.id}
                title={item.cardTitle}
                assessmentYear={item.ayLabel}
                savedDateLabel={item.dateText}
                savedDateIso={item.draft.updated_at}
                amountLabel={item.amountText}
                recipientLabel={item.recipientLabel}
                busy={Boolean(busyId)}
                opening={busyId === item.draft.id}
                confirmingDelete={pendingDelete === item.draft.id}
                labels={{
                  continueWork: copy.continueWork,
                  opening: copy.opening,
                  delete: copy.delete,
                  confirmDelete: copy.confirmDelete,
                  cancel: copy.cancel,
                }}
                onContinue={() => void resume(item.draft)}
                onRequestDelete={() => void remove(item.draft)}
                onConfirmDelete={() => void remove(item.draft)}
                onCancelDelete={() => setPendingDelete(null)}
              />
            ))}
          </div>
        )}

        {error ? (
          <p role="alert" className="mt-3 text-sm text-taxpay-error">
            {error}
          </p>
        ) : null}
      </TaxPayUnifiedTableSection>
    </div>
  );
};

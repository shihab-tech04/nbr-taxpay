import {TaxPayTransactionGrid,TransactionPartyCell,TransactionSummaryCell} from '../ui/TaxPayTransactionGrid';
import {TaxPayModal} from '../ui/TaxPayModal';
import {draftSummary} from '../../services/transactionDraftSummary';
import {formatCurrency} from '../../services/numberFormat';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, FileText, RefreshCw } from 'lucide-react';
import { useAccountIdentity } from '../../services/accountIdentity';
import { useTaxState } from '../../services/taxState';
import { CATEGORY_LABELS } from '../../data/paymentHeads';
import {
  deletePaymentFormDraft, listPaymentFormDrafts,
  type PaymentFormDraft, type PaymentDraftActor, paymentDraftOwnerScope,
} from '../../services/accountPaymentFormDrafts';
import { assertResumablePaymentDraft } from './PaymentDraftEntryGate';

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
  const statusPanel = (message: string, busy = false) => <section id="dashboard-payment-drafts" tabIndex={-1}
    data-testid="dashboard-payment-drafts" aria-labelledby="dashboard-payment-drafts-title"
    aria-busy={busy ? 'true' : undefined}
    className="rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5">
    <div className="flex items-center gap-2">
      <FileText size={20} className="text-taxpay-primary" aria-hidden="true" />
      <h2 id="dashboard-payment-drafts-title" className="text-lg font-semibold text-taxpay-text">
        {tr('Saved payment drafts', 'সংরক্ষিত পেমেন্ট খসড়া')}
      </h2>
    </div>
    <p className="mt-3 text-sm text-taxpay-muted" role="status" aria-live="polite">{message}</p>
  </section>;

  // Keep the selected Follow-ups panel useful while identity loads or changes.
  // Never show a previous owner's rows, and never leave an empty tab.
  if (authLoading) return statusPanel(tr('Loading saved payment drafts…', 'সংরক্ষিত পেমেন্ট খসড়া লোড হচ্ছে…'), true);
  if (!actor) return statusPanel(tr('Sign in to view this account’s saved drafts.', 'এই অ্যাকাউন্টের সংরক্ষিত খসড়া দেখতে সাইন ইন করুন।'));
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
  const draftDate=(value:string)=>Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat(bn?'bn-BD':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'}).format(new Date(value)):tr('Not recorded','তথ্য নেই');

  return <section id="dashboard-payment-drafts" tabIndex={-1} data-testid="dashboard-payment-drafts" aria-labelledby="dashboard-payment-drafts-title"
    className="rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <FileText size={20} className="text-taxpay-primary" aria-hidden="true" />
        <h2 id="dashboard-payment-drafts-title" className="text-lg font-semibold text-taxpay-text">
          {tr('Saved payment drafts', 'সংরক্ষিত পেমেন্ট খসড়া')}
        </h2>
        {!loading && catalog.status === 'ready' &&
          <span className="text-sm text-taxpay-muted">({catalog.rows.length})</span>}
      </div>
      {!loading && <button type="button" onClick={retry} disabled={Boolean(busyId)}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-taxpay-primary hover:bg-taxpay-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary">
        <RefreshCw size={16} aria-hidden="true" />{tr('Refresh', 'নতুন করে লোড')}
      </button>}
    </div>
    <p className="mt-1 text-sm text-taxpay-muted">{tr('Saved drafts from all assessment years.','সব করবর্ষের সংরক্ষিত খসড়া।')}</p>
    {loading ? <p role="status" className="mt-3 text-sm text-taxpay-muted">
      {tr('Loading saved drafts…', 'সংরক্ষিত খসড়া লোড হচ্ছে…')}
    </p> : catalog.status === 'error' ? <p role="alert" className="mt-3 text-sm text-taxpay-error">
      {tr('Drafts could not be loaded. Try again.', 'খসড়াগুলো লোড করা যায়নি। আবার চেষ্টা করুন।')}
    </p> : catalog.rows.length === 0 ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-taxpay-border bg-slate-50 p-4" data-testid="dashboard-drafts-empty">
      <p className="text-sm text-taxpay-muted">{tr('No saved payment drafts yet. Start a payment and select Save Draft to continue later.','এখনো কোনো পেমেন্ট খসড়া নেই। পেমেন্ট শুরু করে খসড়া সংরক্ষণ করলে পরে আবার চালু করতে পারবেন।')}</p>
      {onStartPayment && <button type="button" onClick={onStartPayment}
        className="min-h-11 rounded-lg border border-taxpay-border bg-white px-4 text-sm font-semibold text-taxpay-primary hover:bg-taxpay-light">
        {tr('Start a payment','পেমেন্ট শুরু করুন')} <ArrowRight size={15} className="ml-1 inline" aria-hidden="true"/>
      </button>}
    </div> : <div className="mt-4">
      <TaxPayTransactionGrid language={language} rows={catalog.rows} getRowKey={draft=>draft.id}
        ariaLabel={tr('Saved payment drafts','সংরক্ষিত পেমেন্ট খসড়া')} testId="dashboard-draft-table" mobileTestId="dashboard-draft-cards"
        onViewRow={draft=>{if(!busyId&&sameOwner()){setPendingDelete(null);setViewedDraft({owner:ownerKey,generation:requestGeneration,id:draft.id});}}}
        cells={{
          head:draft=><div data-draft-id={draft.id}><TransactionSummaryCell language={language} values={draftSummary(draft,language).heads}/></div>,
          date:draft=><div className="space-y-1"><time dateTime={draft.updated_at}>{draftDate(draft.updated_at)}</time><TransactionSummaryCell language={language} values={draftSummary(draft,language).years}/></div>,
          by:draft=><TransactionPartyCell language={language} parties={draftSummary(draft,language).payer}/>,
          for:draft=><TransactionPartyCell language={language} parties={draftSummary(draft,language).recipients}/>,
          status:()=> <p className="font-medium text-taxpay-muted">{tr('Draft','খসড়া')}</p>,
          amount:draft=><div><p className="font-semibold tabular-nums">{draftSummary(draft,language).amountMinor===null?'—':formatCurrency(Number(draftSummary(draft,language).amountMinor)/100,language)}</p><p className="text-xs text-taxpay-muted">{tr('Not paid','পরিশোধ নয়')}</p></div>
        }}/>
    </div>}
    {viewed&&<TaxPayModal title={tr('Saved payment draft','সংরক্ষিত পেমেন্ট খসড়া')}
      onClose={()=>{if(!busyId){setViewedDraft(null);setPendingDelete(null);}}}
      footer={<div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={Boolean(busyId)} onClick={()=>void resume(viewed)}
          className="min-h-11 rounded-lg border border-taxpay-primary px-4 font-semibold text-taxpay-primary">
          {busyId===viewed.id?tr('Opening…','খোলা হচ্ছে…'):tr('Continue','চালিয়ে যান')}
        </button>
        {pendingDelete===viewed.id?<><button type="button" disabled={Boolean(busyId)} onClick={()=>void remove(viewed)}
          className="min-h-11 rounded-lg border border-taxpay-error px-3 font-medium text-taxpay-error">{tr('Confirm delete','মুছে ফেলা নিশ্চিত করুন')}</button>
          <button type="button" disabled={Boolean(busyId)} onClick={()=>setPendingDelete(null)} className="min-h-11 rounded-lg px-3">{tr('Cancel','বাতিল')}</button></>:<button type="button" disabled={Boolean(busyId)} onClick={()=>void remove(viewed)}
          className="min-h-11 rounded-lg border border-taxpay-border px-3">{tr('Delete','মুছুন')}</button>}
      </div>}>
      <div className="space-y-3">
        <h3 className="font-semibold">{CATEGORY_LABELS[viewed.service]?.[language]??viewed.service}</h3>
        <p className="text-sm text-taxpay-muted">{tr('Last saved:','সর্বশেষ সংরক্ষণ:')} {draftDate(viewed.updated_at)}</p>
        <p className="text-sm">{tr('Payment heads','পেমেন্ট খাত')}: {draftSummary(viewed,language).heads.join(' · ')}</p>
        <p className="text-sm">{tr('Assessment year','করবর্ষ')}: {draftSummary(viewed,language).years.join(' · ')||'—'}</p>
        <p className="text-sm font-medium">{tr('Facilitated for','যার জন্য পরিশোধ')}</p>
        {draftSummary(viewed,language).recipients.map((party,index)=><TransactionPartyCell key={index} language={language} parties={[party]}/>)}
        <p className="text-sm text-taxpay-muted">{tr('Saved draft only — no payment or settlement has been confirmed.','শুধু সংরক্ষিত খসড়া — পরিশোধ বা নিষ্পত্তি নিশ্চিত হয়নি।')}</p>
        {error&&<p role="alert" className="text-sm text-taxpay-error">{error}</p>}
      </div>
    </TaxPayModal>}
    {error && <p role="alert" className="mt-3 text-sm text-taxpay-error">{error}</p>}
  </section>;
};

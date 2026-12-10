import { useEffect, useState } from 'react';
import type { Language } from '../../types/tax';
import type { PaymentAccountProfile } from '../../services/paymentAccountProfile';
import { getDemoUser, type DemoUserId } from '../../data/demoUsers';
import { getHostedAuthorizations, performHostedAuthorization, userIdForHostedTin, type HostedAuthorization } from '../../services/hostedDemoAuthorizations';
import { useDemoSqlProfileAndServiceRecords, type DemoServiceCode } from '../../services/demoSqlProfiles';
import { activeAuthorizedTaxpayers, accountPaymentSuggestions } from '../../services/signedInPaymentContext';
import type {PaymentSuggestion,PaymentSuggestionMode} from '../../services/signedInPaymentContext';
import { TaxpayerIdentityDetailCard } from '../ui/TaxpayerIdentityCard';

const title: Record<DemoServiceCode, { en: string; bn: string }> = {
  TAX_WITH_RETURN: { en: 'Tax with Return', bn: 'রিটার্নসহ কর' },
  ADVANCE_TAX: { en: 'Advance Tax', bn: 'অগ্রিম কর' },
  ASSESSED_DEMAND: { en: 'Assessed Demand', bn: 'নির্ধারিত কর দাবি' },
  PENALTY: { en: 'Penalty', bn: 'জরিমানা' },
  SOURCE_TAX_DEPOSIT: { en: 'Source Tax Deposit', bn: 'উৎসে কর জমা' },
  APPELLATE_TRIBUNAL: { en: 'Appellate Tribunal', bn: 'আপিল ট্রাইব্যুনাল' },
  OTHER_TAX_PAYMENT: { en: 'Other Tax Payment', bn: 'অন্যান্য কর' },
  TRAVEL_TAX: { en: 'Travel Tax', bn: 'ভ্রমণ কর' },
};

export function SignedInTaxpayerCard({ profile, language, id = 'guest-tin' }: {
  profile: PaymentAccountProfile | null; language: Language; id?: string;
}) {
  const tr = (en: string, bn: string) => language === 'bn' ? bn : en;
  return <TaxpayerIdentityDetailCard
    variant="signed-in"
    as="section"
    id={id}
    tabIndex={-1}
    ariaLabel={tr('Account taxpayer details', 'অ্যাকাউন্টের করদাতার তথ্য')}
    className="account-taxpayer-summary col-span-full"
    heading={<div className="account-taxpayer-summary__heading mb-3">
      <h3 className="text-sm font-semibold text-taxpay-text">{tr('Taxpayer details', 'করদাতার তথ্য')}</h3>
    </div>}
    listClassName="account-taxpayer-summary__fields grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2"
    fields={profile ? ([
      ['name', tr('Taxpayer name', 'করদাতার নাম'), language === 'bn' ? profile.nameBn : profile.nameEn],
      ['tin', tr('Taxpayer TIN', 'করদাতার টিআইএন'), profile.tin],
      ['mobile', tr('Receipt mobile', 'রসিদের মোবাইল'), profile.receiptMobile],
      ['zone', tr('Taxes Zone', 'কর অঞ্চল'), profile.taxZone],
      ['circle', tr('Taxes Circle', 'কর সার্কেল'), profile.taxCircle],
    ] as const).map(([key, label, value]) => ({
      key,
      label,
      value: value || '—',
      rowClassName: 'min-w-0',
      dtClassName: 'text-xs font-medium text-slate-500',
      ddClassName: 'mt-1 break-words text-sm font-semibold text-slate-800',
    })) : undefined}
    emptyMessage={<p role="status" className="text-sm text-slate-600">{tr('Your linked taxpayer profile is unavailable. Check your account before continuing.', 'সংযুক্ত করদাতার তথ্য পাওয়া যায়নি। এগোনোর আগে অ্যাকাউন্ট দেখুন।')}</p>}
  />;
}

/** Hosted demonstration consent only. This component does not grant payment authorization. */
export function AuthorizedTaxpayerChoices({ actor, language, selectedTin, addedTins = [], allowAdd = false, onSelect, onManage }: {
  actor: DemoUserId | null; language: Language; selectedTin: string;
  addedTins?: readonly string[]; allowAdd?: boolean;
  onSelect: (tin: string, name: string) => void; onManage: () => void;
}) {
  const [records, setRecords] = useState<HostedAuthorization[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [now, setNow] = useState(() => Date.now());
  const [requesting, setRequesting] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState<string | null>(null);
  const tr = (en: string, bn: string) => language === 'bn' ? bn : en;
  useEffect(() => {
    if (!actor) { setRecords([]); setStatus('ready'); return; }
    let mounted = true;
    const refresh = async () => {
      try {
        const latest = await getHostedAuthorizations(actor);
        if (mounted) { setRecords(latest); setStatus('ready'); setNow(Date.now()); }
      } catch {
        if (mounted) { setRecords([]); setStatus('error'); }
      }
    };
    setRecords([]); setStatus('loading'); void refresh();
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, [actor]);
  const choices = actor && status === 'ready' ? activeAuthorizedTaxpayers(records, actor, now) : [];
  const pending = actor && status === 'ready'
    ? records.filter(record => record.payerId === actor && (record.status === 'PENDING' || record.status === 'CODE_ISSUED'))
    : [];
  const expired = actor && status === 'ready'
    ? records.filter(record => record.payerId === actor && record.status === 'EXPIRED')
    : [];
  const candidate = userIdForHostedTin(selectedTin);
  const canRequest = status === 'ready' && actor && candidate && actor !== candidate &&
    !records.some(record => record.payerId === actor && record.taxpayerId === candidate &&
      (record.status === 'PENDING' || record.status === 'CODE_ISSUED' || record.status === 'ACTIVE')) &&
    !choices.some(choice => choice.tin === selectedTin);
  const requestConsent = async () => {
    if (!actor || !canRequest || requesting) return;
    setRequestFeedback(null); setRequesting(true);
    try {
      await performHostedAuthorization(actor, 'request', { tin: selectedTin });
      setRequestFeedback(tr('Authorization requested. The taxpayer must approve before you can continue.', 'অনুমোদনের অনুরোধ পাঠানো হয়েছে। এগোনোর আগে করদাতাকে অনুমোদন দিতে হবে।'));
      setRecords(await getHostedAuthorizations(actor));
      setStatus('ready'); setNow(Date.now());
    } catch (error) {
      setRequestFeedback(error instanceof Error ? error.message : tr('Unable to request authorization.', 'অনুমোদন অনুরোধ ব্যর্থ হয়েছে।'));
    } finally { setRequesting(false); }
  };
  return <section aria-label={tr('Authorized taxpayers', 'অনুমোদিত করদাতা')}
    className="account-authorizations col-span-full" data-testid="authorized-taxpayer-choices">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-taxpay-text">{tr('Authorized taxpayers', 'অনুমোদিত করদাতা')}</h3>
      <button type="button" className="min-h-10 text-sm font-semibold text-taxpay-primary no-underline"
        onClick={onManage}>{tr('Manage authorization', 'অনুমোদন পরিচালনা করুন')}</button>
    </div>
    <p className="mt-1 text-sm text-slate-600">{tr('Choose an authorized taxpayer or enter a TIN below. New demo authorization requests require the taxpayer’s approval before you can pay.', 'অনুমোদিত করদাতা বাছুন অথবা নিচে টিআইএন লিখুন। নতুন ডেমো অনুমোদনের অনুরোধে পেমেন্টের আগে করদাতার সম্মতি প্রয়োজন।')}</p>
    {status === 'loading' && <p role="status" className="mt-3 text-sm text-slate-600">{tr('Checking authorizations…', 'অনুমোদন যাচাই হচ্ছে…')}</p>}
    {status === 'error' && <p role="alert" className="mt-3 text-sm text-rose-700">{tr('Authorizations could not be verified. Try Manage authorization.', 'অনুমোদন যাচাই করা যায়নি। অনুমোদন পরিচালনা করুন-এ যান।')}</p>}
    {status === 'ready' && choices.length > 0 && <p className="mt-3 text-sm font-semibold text-taxpay-dark">{tr('You can pay for these taxpayers', 'এই করদাতাদের জন্য পরিশোধ করতে পারবেন')}: {choices.length}</p>}
    {choices.length > 0 && <div role="group" aria-label={tr('Choose authorized taxpayer', 'অনুমোদিত করদাতা নির্বাচন')} className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {choices.map(choice => <button key={choice.authorizationId} type="button" aria-pressed={selectedTin === choice.tin}
        disabled={addedTins.includes(choice.tin) && choice.tin !== selectedTin}
        onClick={() => onSelect(choice.tin, language === 'bn' ? choice.nameBn : choice.nameEn)}
        className={`min-h-16 rounded-lg border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary ${selectedTin === choice.tin ? 'border-taxpay-primary bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}`}>
        <p className="text-sm font-semibold text-taxpay-text">{language === 'bn' ? choice.nameBn : choice.nameEn}</p>
        <p className="mt-1 text-xs text-slate-600">{tr('TIN', 'টিআইএন')}: {choice.tin}</p>
        <p className="mt-1 text-xs font-semibold text-taxpay-primary">{addedTins.includes(choice.tin)
          ? tr('Already in this payment', 'এই পেমেন্টে ইতিমধ্যে যুক্ত')
          : allowAdd ? tr('Add to this payment', 'এই পেমেন্টে যোগ করুন')
          : tr('Use this taxpayer', 'এই করদাতাকে নির্বাচন করুন')}</p>
      </button>)}
    </div>}
    {pending.length > 0 && <div className="account-authorizations__pending" aria-label={tr('Requests awaiting approval', 'অনুমোদনের অপেক্ষায় থাকা অনুরোধ')}>
      <h4>{tr('Awaiting authorization', 'অনুমোদনের অপেক্ষায়')}: {pending.length}</h4>
      {pending.map(record => {
        const taxpayer = getDemoUser(record.taxpayerId);
        return <p key={record.id} className="account-authorizations__pending-item">
          <strong>{taxpayer ? (language === 'bn' ? taxpayer.nameBn : taxpayer.nameEn) : record.taxpayerId}</strong>
          {taxpayer && <span>{tr('TIN', 'টিআইএন')}: {taxpayer.tin}</span>}
          <span>{record.status === 'CODE_ISSUED'
            ? tr('Awaiting your code confirmation', 'আপনার কোড নিশ্চিত করার অপেক্ষায়')
            : tr('Awaiting taxpayer approval', 'করদাতার অনুমোদনের অপেক্ষায়')}</span>
        </p>;
      })}
    </div>}
    {expired.length > 0 && <p className="account-authorizations__expired" role="status">
      {tr('Expired authorization requests', 'মেয়াদোত্তীর্ণ অনুমোদন অনুরোধ')}: {expired.length}.
      {' '}{tr('You can send a new request from Manage authorization.', 'অনুমোদন পরিচালনা থেকে নতুন অনুরোধ পাঠাতে পারবেন।')}
    </p>}
    {status === 'ready' && !choices.length && <div className="account-authorizations__empty" role="status">
      <p className="font-semibold">{tr('You have no approved taxpayers yet', 'এখনও কোনো অনুমোদিত করদাতা নেই')}</p>
      <p>{tr('Enter the taxpayer’s TIN below to request demo authorization. The taxpayer must approve before you can pay from this account.', 'ডেমো অনুমোদনের অনুরোধ করতে নিচে করদাতার টিআইএন দিন। এই অ্যাকাউন্ট থেকে পেমেন্টের আগে করদাতাকে অনুমোদন দিতে হবে।')}</p>
    </div>}
    {status === 'ready' && selectedTin && !choices.some(choice => choice.tin === selectedTin) && !canRequest && <p className="account-authorizations__selection-note" role="status">{tr('This TIN is not on your approved list. Choose an approved taxpayer or manage access before continuing.', 'এই টিআইএন অনুমোদিত তালিকায় নেই। অনুমোদিত করদাতা বাছুন অথবা এগোনোর আগে অনুমোদন পরিচালনা করুন।')}</p>}
    {canRequest && <button type="button" disabled={requesting} onClick={() => void requestConsent()}
      className="mt-3 min-h-11 rounded-lg border border-taxpay-primary px-4 text-sm font-semibold text-taxpay-primary hover:bg-blue-50 disabled:opacity-60">
      {requesting ? tr('Requesting…', 'অনুরোধ পাঠানো হচ্ছে…') : tr('Request authorization for this TIN', 'এই টিআইএন-এর জন্য অনুমোদন চান')}
    </button>}
    {requestFeedback && <p role="status" className="mt-2 text-sm text-slate-600">{requestFeedback}</p>}
    {!actor && <p className="mt-2 text-xs text-slate-600">{tr('Account-based authorization suggestions require a verified, supported account.', 'অ্যাকাউন্টভিত্তিক অনুমোদনের জন্য যাচাইকৃত সমর্থিত অ্যাকাউন্ট প্রয়োজন।')}</p>}
  </section>;
}

/** Scenario history can suggest category/year, but cannot establish a current liability. */
export function AccountPaymentSuggestions({ userId, language, mode, taxpayerLabel, onChoose }: {
  userId: DemoUserId | null; language: Language; mode: PaymentSuggestionMode;
  taxpayerLabel?: string;
  onChoose?: (suggestion:PaymentSuggestion) => void;
}) {
  const data = useDemoSqlProfileAndServiceRecords(userId);
  const suggestions = userId && data.userId === userId && data.status === 'ready'
    ? accountPaymentSuggestions(data.records, mode, userId) : [];
  const tr = (en: string, bn: string) => language === 'bn' ? bn : en;
  return <section className="mb-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
    aria-label={tr('Payment suggestions', 'পরিশোধের পরামর্শ')} data-testid="payment-suggestions">
    <h3 className="text-sm font-semibold text-taxpay-text">{tr('Payment suggestions from scenario history', 'সিনারিও ইতিহাস থেকে পেমেন্টের পরামর্শ')}</h3>
    {taxpayerLabel && <p className="mt-1 text-xs font-medium text-slate-700">{tr('For taxpayer: ', 'করদাতা: ')}{taxpayerLabel}</p>}
    <p className="mt-1 text-xs text-slate-600">{tr('Scenario records suggest category and year only; they provide no current payable amount, exact head or NBR reference. Confirm the head and enter any current reference and amount yourself.', 'সিনারিও রেকর্ড শুধু খাত ও করবর্ষের ইঙ্গিত দেয়; এতে বর্তমান প্রদেয় পরিমাণ, নির্দিষ্ট খাত বা এনবিআর রেফারেন্স নেই। খাত নিশ্চিত করে বর্তমান রেফারেন্স ও পরিমাণ নিজে লিখুন।')}</p>
    {data.status === 'loading' && <p className="mt-2 text-sm text-slate-600">{tr('Loading account records…', 'অ্যাকাউন্টের রেকর্ড লোড হচ্ছে…')}</p>}
    {data.status === 'error' && <p className="mt-2 text-sm text-slate-600">{tr('Record suggestions are unavailable. Continue by choosing a payment head below.', 'রেকর্ডভিত্তিক পরামর্শ পাওয়া যাচ্ছে না। নিচে পরিশোধ খাত নির্বাচন করুন।')}</p>}
    {!userId&&<p className="mt-2 rounded-lg border border-dashed border-slate-300 bg-white p-3 text-sm text-slate-600" role="status">
      {tr('No approved scenario taxpayer profile is linked to this application account. Choose a payment head manually.', 'এই অ্যাপ অ্যাকাউন্টে কোনো অনুমোদিত সিনারিও করদাতা প্রোফাইল সংযুক্ত নেই। নিজে পেমেন্ট খাত নির্বাচন করুন।')}
    </p>}
    {data.status === 'ready' && userId && !data.profile && <p role="status" className="mt-2 text-sm text-slate-600">
      {tr('No scenario taxpayer profile is available. Choose a payment head manually.', 'কোনো সিনারিও করদাতা প্রোফাইল নেই। নিজে পেমেন্ট খাত নির্বাচন করুন।')}
    </p>}
    {data.status === 'ready' && userId && data.profile && <p className="mt-2 text-xs text-slate-600" data-testid="payment-suggestion-taxpayer">
      {tr('Scenario profile: ', 'সিনারিও প্রোফাইল: ')}{language === 'bn' ? data.profile.nameBn || userId : data.profile.nameEn || userId}
    </p>}
    {suggestions.length > 0 && <ul className="mt-3 grid list-none gap-2">
      {suggestions.map(suggestion => <li key={suggestion.serviceCode} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">{title[suggestion.serviceCode][language]}</p>
          <p className="mt-1 text-xs text-slate-600">{tr('Scenario record: ','সিনারিও রেকর্ড: ')}<span className="font-mono">{suggestion.recordId}</span></p>
          <p className="mt-1 text-xs text-slate-600">{suggestion.requiresReview
            ? tr('Check the existing record before paying again.', 'আবার পরিশোধের আগে আগের রেকর্ডটি দেখুন।')
            : tr('Previously selected. Choose again if applicable.', 'আগে নির্বাচিত হয়েছিল। প্রযোজ্য হলে আবার বেছে নিন।')}
            {suggestion.assessmentYear ? ` · ${suggestion.assessmentYear}` : ''}
          </p>
        </div>
        {!suggestion.requiresReview && onChoose && <button type="button" onClick={() => onChoose(suggestion)}
          className="min-h-10 rounded-lg border border-taxpay-primary px-3 text-xs font-semibold text-taxpay-primary hover:bg-blue-50">
          {tr('Use service and year', 'সেবা ও করবর্ষ ব্যবহার করুন')}</button>}
      </li>)}
    </ul>}
    {data.status === 'ready' && userId && data.profile && suggestions.length === 0 && <p className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white p-3 text-sm text-slate-600" role="status">
      {tr('No matching scenario history is available for this service. Choose a payment head manually.', 'এই সেবার কোনো মিল থাকা সিনারিও ইতিহাস নেই। নিজে পেমেন্ট খাত নির্বাচন করুন।')}
    </p>}
  </section>;
}

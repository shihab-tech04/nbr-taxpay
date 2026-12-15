import {TaxPayTransactionGrid,TransactionSummaryCell,TransactionPartyCell,TransactionDateAyCell} from '../ui/TaxPayTransactionGrid';
import {TaxPayModal} from '../ui/TaxPayModal';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import React, { useEffect, useState } from 'react';
import { getStoryNotices, getStorySessionPayments } from '../../services/simulatedPaymentStory';
import { reconcileStoryPaymentNotices, type VerifiedStoryPaymentNotice } from '../../services/storyNotificationReconciliation';
import { formatSimulatedAmount } from '../../services/simulatedPaymentsApi';
import {TaxPayActiveFilterChips,TaxPayOfficeRegisterFooter,TaxPayOfficeRegisterToolbar,TaxPayTableState} from '../ui/TaxPayDataTable';
import {formatUiDateTime} from '../../utils/timeFormat';
import {downloadTableCsv} from '../../utils/unifiedTableHelpers';

/** The browser-session payment inbox is separate from authenticated tax identity.
 * It reads the existing SQL notification and matching SQL payment every time;
 * neither a receipt preview nor an in-memory UI event is payment settlement.
 */
export const SessionPaymentNotifications: React.FC<{ language: 'en' | 'bn' }> = ({ language }) => {
  const [notices, setNotices] = useState<VerifiedStoryPaymentNotice[]>([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId,setSelectedId]=useState<VerifiedStoryPaymentNotice['id']|null>(null);
  const selected=notices.find(notice=>notice.id===selectedId);
  const [knownSession, setKnownSession] = useState(() => {
    try { return sessionStorage.getItem('taxpay-guest-story-payment') === 'true'; }
    catch { return false; }
  });
  const bn = language === 'bn';
  const label = (en: string, bangla: string) => bn ? bangla : en;

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const [events, payments] = await Promise.all([getStoryNotices(), getStorySessionPayments()]);
        const verified = reconcileStoryPaymentNotices(events, payments);
        if (active) {
          setNotices(verified);
          setKnownSession(previous => previous || verified.length > 0);
          setError('');
        }
      } catch {
        if (active) {
          setNotices([]);
          setError(bn ? 'পেমেন্ট বিজ্ঞপ্তি যাচাই করা যায়নি।' : 'Could not verify this browser session’s payment notifications.');
        }
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 7000);
    return () => { active = false; window.clearInterval(interval); };
  }, [language]);

  const query=search.trim().toLocaleLowerCase();
  const filtered=notices.filter(notice=>!query || [notice.paymentId,String(notice.amountMinor),notice.createdAt].some(value=>value.toLocaleLowerCase().includes(query)));
  if (!knownSession && notices.length === 0) return null;
  return <section className="taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white" aria-live="polite" aria-label={label('This browser’s payment notifications', 'এই ব্রাউজারের পেমেন্ট বিজ্ঞপ্তি')} data-testid="session-payment-register">
    <TaxPayOfficeRegisterToolbar
      language={language}
      title={label('This browser’s payment notifications', 'এই ব্রাউজারের পেমেন্ট বিজ্ঞপ্তি')}
      description={label('Records from this browser session. Settlement and tax credit are not confirmed.', 'এই ব্রাউজার সেশনের রেকর্ড। নিষ্পত্তি ও কর ক্রেডিট নিশ্চিত হয়নি।')}
      count={filtered.length}
      total={notices.length}
      countLabel={label('Records','রেকর্ড')}
      searchValue={search}
      searchLabel={label('Find a payment update','পেমেন্টের হালনাগাদ খুঁজুন')}
      searchPlaceholder={label('Search payment reference or date','পেমেন্ট রেফারেন্স বা তারিখ')}
      onSearchChange={notices.length > 0 ? setSearch : undefined}
      onDownload={()=>downloadTableCsv(
        'Sohojkor_session_payment_notifications.csv',
        [label('Reference','রেফারেন্স'),label('Service','সেবা'),label('Date','তারিখ'),label('Amount (৳)','পরিমাণ (৳)')],
        filtered.map(n=>[n.paymentId,recordedActivityCategoryLabel(n.service,language),formatUiDateTime(n.createdAt,language),formatSimulatedAmount(n.amountMinor,language)]),
      )}
      downloadLabel={label('Download session payment notifications CSV','সেশন পেমেন্ট বিজ্ঞপ্তি CSV ডাউনলোড')}
      downloadDisabled={Boolean(error)||filtered.length===0}
    />
    <TaxPayActiveFilterChips
      language={language}
      clearLabel={label('Clear search','অনুসন্ধান মুছুন')}
      onClear={()=>setSearch('')}
      filters={search.trim()?[{key:'search',label:label('Search: ','অনুসন্ধান: ')+search.trim(),onRemove:()=>setSearch('')}]:[]}
    />
    {error ? <TaxPayTableState tone="error" description={error}/> :
      notices.length === 0 ? <TaxPayTableState>{label('No payment notifications in this session.', 'এই সেশনে কোনো পেমেন্ট বিজ্ঞপ্তি নেই।')}</TaxPayTableState> :
      filtered.length===0 ? <TaxPayTableState>{label('No payment updates match your search.','অনুসন্ধানে কোনো পেমেন্ট হালনাগাদ পাওয়া যায়নি।')}</TaxPayTableState> :
      <TaxPayTransactionGrid language={language} rows={filtered} getRowKey={notice=>String(notice.id)}
        ariaLabel={label('Browser session payment register','ব্রাউজার সেশনের পেমেন্ট রেকর্ড')}
        testId="session-payment-table" mobileTestId="session-payment-cards"
        onViewRow={notice=>setSelectedId(notice.id)}
        cells={{
          head:notice=><TransactionSummaryCell language={language} values={[recordedActivityCategoryLabel(notice.service,language)]} reference={notice.paymentId}/>,
          date:notice=><TransactionDateAyCell assessmentYear="—" dateTime={<time dateTime={notice.createdAt}>{formatUiDateTime(notice.createdAt,language)}</time>}/>,
          by:()=> <TransactionPartyCell language={language} parties={[]}/>,
          for:()=> <TransactionPartyCell language={language} parties={[]}/>,
          status:()=> <p>{label('Payment record saved','পেমেন্ট রেকর্ড সংরক্ষিত')}</p>,
          amount:notice=><p className="font-semibold tabular-nums">{formatSimulatedAmount(notice.amountMinor,language)}</p>
        }}/>}
    <TaxPayOfficeRegisterFooter shown={error?0:filtered.length} total={error?0:notices.length}
      labels={{showing:label('Showing','দেখানো হচ্ছে'),of:label('of','মোট'),records:label('records','রেকর্ড')}}/>
    {selected&&<TaxPayModal title={label('Payment record saved','পেমেন্ট রেকর্ড সংরক্ষিত')} onClose={()=>setSelectedId(null)} hideFooter>
      <div className="space-y-3">
        <p className="break-all">{label('Reference','রেফারেন্স')}: {selected.paymentId}</p>
        <p>{recordedActivityCategoryLabel(selected.service,language)}</p>
        <time dateTime={selected.createdAt}>{formatUiDateTime(selected.createdAt,language)}</time>
        <p className="font-semibold">{formatSimulatedAmount(selected.amountMinor,language)}</p>
        <p>{label('Settlement and tax credit are not confirmed.','নিষ্পত্তি ও কর ক্রেডিট নিশ্চিত হয়নি।')}</p>
      </div>
    </TaxPayModal>}
  </section>;
};

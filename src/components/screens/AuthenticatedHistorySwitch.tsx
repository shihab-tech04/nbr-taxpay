import React, {useEffect,useState} from 'react';
import {getBoundSimulationUser} from '../../services/simulatedPaymentsApi';
import {historyModeForBoundId} from '../../services/accountHistoryMode';
import {AccountReviewHistory} from './AccountReviewHistory';
import {AccountBeneficiaryHistory} from './AccountBeneficiaryHistory';
import {DemoPaymentActivity} from './DemoPaymentActivity';
import {TaxpayerPageHeading, TaxpayerPageShell} from '../layout/TaxpayerPageStructure';

/** Keep existing authorized private simulator when an actual binding exists.
 * Unbound accounts may still inspect their own nonfinancial requests without TIN.
 * A stale previous user's simulation mode must never be reused across Auth users.
 */
export const AuthenticatedHistorySwitch:React.FC<{ownerUid:string;language:'en'|'bn';activityTabs?:boolean}>=
({ownerUid,language,activityTabs=false})=>{
  const [resolved,setResolved]=useState<{uid:string|null;mode:'loading'|'simulation'|'reviews'}>(
    {uid:null,mode:'loading'});
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    setResolved({uid:ownerUid,mode:'loading'});
    getBoundSimulationUser().then(result=>{
      if(active)setResolved({uid:ownerUid,mode:historyModeForBoundId(result)});
    }).catch(()=>{
      // No simulator entitlement is granted on RPC errors. An authenticated
      // user can still read their own existing RLS-limited review records.
      if(active)setResolved({uid:ownerUid,mode:'reviews'});
    });
    return()=>{active=false;};
  },[ownerUid,revision]);
  const mode=resolved.uid===ownerUid?resolved.mode:'loading';
  if(mode==='simulation')return <>
    <DemoPaymentActivity activityTabs={activityTabs}/>
    <div className="mx-auto max-w-7xl px-3 pb-12 sm:px-5">
      <AccountBeneficiaryHistory key={ownerUid} ownerUid={ownerUid} language={language}/>
    </div>
  </>;
  // AccountReviewHistory already includes its owner-scoped beneficiary payment history.
  // Do not mount the same SQL data/receipt controls twice for unbound accounts.
  if(mode==='reviews')return <AccountReviewHistory ownerUid={ownerUid} language={language} activityTabs={activityTabs}/>;
  return <TaxpayerPageShell className="mx-auto max-w-7xl space-y-4 pb-12">
    <TaxpayerPageHeading title={language==='bn'?'অ্যাকাউন্টের কার্যক্রম':'Account activity'}
      description={language==='bn'?'সংরক্ষিত কার্যক্রম যাচাই হচ্ছে…':'Checking access to saved records…'}/>
    <p role="status" className="rounded-2xl border border-taxpay-border bg-white p-5 text-sm text-taxpay-muted">
      {language==='bn'?'অ্যাকাউন্টের তথ্য যাচাই হচ্ছে…':'Checking account access…'}
    </p>
    <button type="button" onClick={()=>setRevision(v=>v+1)}
      className="min-h-11 rounded-lg border border-taxpay-border bg-white px-4 text-sm font-semibold text-taxpay-primary hover:bg-taxpay-light">
      {language==='bn'?'আবার চেষ্টা করুন':'Retry'}
    </button>
  </TaxpayerPageShell>;
};

import React from 'react';
import {createRoot} from 'react-dom/client';
import {EventBasedTaxLedger,type TaxAccountEvent} from '../../src/components/screens/EventBasedTaxLedger';
import '../../src/index.css';
// Explicit test-only financial projection; not hosted financial evidence.
const language=new URLSearchParams(location.search).get('lang')==='bn'?'bn':'en';
const base:TaxAccountEvent={id:'posting',occurredAt:'2026-11-25T12:00:00Z',code:'EXTERNAL_OFFICIAL_TAX_CREDIT',title:'Official credit',assessmentYear:'2026-27',taxType:language==='bn'?'আয়কর':'Income tax',component:language==='bn'?'উৎসে কর কর্তন':'Tax withheld at source',amountMinor:10000,effectMinor:-10000,balanceAfterMinor:0,actor:'Test source',source:'Test system',dhara:'Income Tax Act, 2023 — Section 102',creditEvidenceStatus:'OFFICIAL_POSTING',reference:'TEST-ONLY',status:'OFFICIAL_CREDIT_POSTED'};
const events:TaxAccountEvent[]=[
 ...Array.from({length:12},(_,i)=>({...base,id:'posting-'+String(i).padStart(2,'0'),occurredAt:new Date(Date.UTC(2026,10,25-i,12)).toISOString(),balanceAfterMinor:i*10000,reference:'TEST-'+i})),
 {...base,id:'recorded',code:'EXTERNAL_PAYMENT_RECORDED',title:'Recorded-only evidence',effectMinor:null,balanceAfterMinor:null,creditEvidenceStatus:'RECORDED_ONLY',status:'PENDING'},
 {...base,id:'unknown',occurredAt:'2026-11-01T12:00:00Z',taxType:undefined,component:'Unclassified source head',dhara:'Section 64',balanceAfterMinor:null}
];
// Separate explicitly synthetic case: confirmed posting classifications and exclusions.
if(new URLSearchParams(location.search).get('case')==='posting-types'){
  events.splice(0,events.length,...[
    ['LIABILITY_CREATED',10000],['PAYMENT_POSTED',-2000],['REFUND_POSTED',200],
    ['ADJUSTMENT_POSTED',-100],['CORRECTION_POSTED',100],['PENALTY_POSTED',300],['REVERSAL_POSTED',2000]
  ].map(([code,effect],i)=>({...base,id:'class-'+i,code:String(code),title:String(code),component:String(code),creditEvidenceStatus:undefined,status:'CONFIRMED',effectMinor:Number(effect),balanceAfterMinor:null,occurredAt:new Date(Date.UTC(2026,10,25-i,12)).toISOString()})),
  {...base,id:'pending',code:'PAYMENT_PENDING',component:'Pending fixture',status:'PENDING',effectMinor:null,balanceAfterMinor:null,creditEvidenceStatus:undefined},
  {...base,id:'failed',code:'PAYMENT_FAILED',component:'Failed fixture',status:'FAILED',effectMinor:null,balanceAfterMinor:null,creditEvidenceStatus:undefined});
}
// Unsorted, deliberately long bilingual display records; test-only, never persisted.
if(new URLSearchParams(location.search).get('case')==='layout-order'){
  const head=language==='bn'
    ?'উৎসে কর কর্তন এবং অগ্রিম কর সমন্বয়ের দীর্ঘ বিবরণ ও প্রযোজ্য বিধান'
    :'Withholding and advance tax adjustment with a long explanatory tax head';
  const rows:TaxAccountEvent[]=Array.from({length:15},(_,i)=>({
    ...base,id:'order-'+String(i).padStart(2,'0'),
    occurredAt:i<2?'2026-11-25T12:00:00Z':i===2?'2026-11-25T15:00:00+06:00':new Date(Date.UTC(2026,10,25-i,12)).toISOString(),
    assessmentYear:i<12?'2025-2026':'2024-2025',
    code:i%2===0?'PAYMENT_POSTED':'LIABILITY_CREATED',
    title:'Test posting',component:head+' '+i,
    amountMinor:99999999999,effectMinor:i%2===0?-99999999999:99999999999,
    balanceAfterMinor:i===0?0:99999999999-i*100,
    creditEvidenceStatus:undefined,status:'CONFIRMED',reference:'ORDER-'+i
  }));
  const pending:TaxAccountEvent[]=rows.slice(0,3).map((e,i)=>({...e,id:'pending-'+i,title:'Recorded-only '+i,code:'PAYMENT_PENDING',effectMinor:null,balanceAfterMinor:null,status:'PENDING',creditEvidenceStatus:'RECORDED_ONLY'}));
  events.splice(0,events.length,...rows.slice().reverse(),...pending.slice().reverse());
}
createRoot(document.getElementById('root')!).render(<div className="taxpay-taxpayer-reference taxpay-citizen-shell"><main id="main-content"><div className="taxpayer-workspace min-w-0 max-w-full p-4"><EventBasedTaxLedger events={events} language={language} financialPresentation financialBalanceVerified/></div></main></div>);

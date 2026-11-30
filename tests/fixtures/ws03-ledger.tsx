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
createRoot(document.getElementById('root')!).render(<div className="taxpay-taxpayer-reference taxpay-citizen-shell"><div className="taxpayer-workspace min-w-0 max-w-full p-4"><EventBasedTaxLedger events={events} language={language} financialPresentation financialBalanceVerified/></div></div>);

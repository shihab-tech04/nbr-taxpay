import React from 'react';
import {createRoot} from 'react-dom/client';
import {EventBasedTaxLedger,type TaxAccountEvent} from '../../src/components/screens/EventBasedTaxLedger';
import '../../src/index.css';
const language=new URLSearchParams(location.search).get('lang')==='bn'?'bn':'en';
const base:TaxAccountEvent={id:'recorded',occurredAt:'2026-11-25T00:00:00Z',code:'EXTERNAL_PAYMENT_RECORDED',title:'Recorded payment',assessmentYear:'2026-27',component:'Deposit interest',amountMinor:1234500,effectMinor:null,balanceAfterMinor:null,actor:'Source system',source:'e-TDS',sourceCode:'ETDS',creditEvidenceStatus:'RECORDED_ONLY',reference:'FIXTURE-RECORDED'};
const events:TaxAccountEvent[]=[
 {...base,dhara:'Section 64'},
 {...base,id:'verified',reference:'FIXTURE-CREDIT',title:'Official credit',code:'EXTERNAL_OFFICIAL_TAX_CREDIT',dhara:'Income Tax Act, 2023 — Section 102',effectMinor:-1234500,balanceAfterMinor:9876500,creditEvidenceStatus:'OFFICIAL_POSTING'},
 {...base,id:'related',reference:'FIXTURE-RELATED',title:'Recorded payment with explicit provision',dhara:'Income Tax Act, 2023 — Section 89'},
 {...base,id:'missing',reference:'FIXTURE-MISSING',title:'No source section'}
];
createRoot(document.getElementById('root')!).render(<div className="taxpay-taxpayer-reference taxpay-citizen-shell"><div className="taxpayer-workspace min-w-0 max-w-full p-4"><EventBasedTaxLedger events={events} language={language} showExternalSources financialBalanceVerified/></div></div>);

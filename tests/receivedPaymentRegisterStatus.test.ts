import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterReceivedPaymentRegisterStatus,
  matchesReceivedPaymentRegisterStatus,
  receivedPaymentRegisterStatusOptions,
} from '../src/services/receivedPaymentRegisterStatus';

const rows:{id:string;paymentStatus?:string|null}[]=[
  {id:'completed',paymentStatus:'SIMULATED_SUCCESS'},
  {id:'initiated',paymentStatus:'SIMULATED_INITIATED'},
  {id:'recorded'},
  {id:'recorded-null',paymentStatus:null},
];

test('payment status filter labels are exact in English and Bangla while values stay stable',()=>{
  assert.deepEqual(receivedPaymentRegisterStatusOptions('en'),[
    {value:'SIMULATED_SUCCESS',label:'Completed'},
    {value:'SIMULATED_INITIATED',label:'Initiated'},
    {value:'recorded',label:'Recorded — settlement not confirmed'},
  ]);
  assert.deepEqual(receivedPaymentRegisterStatusOptions('bn'),[
    {value:'SIMULATED_SUCCESS',label:'সম্পন্ন'},
    {value:'SIMULATED_INITIATED',label:'শুরু হয়েছে'},
    {value:'recorded',label:'নথিভুক্ত — নিষ্পত্তি নিশ্চিত নয়'},
  ]);
});

test('each filter value selects only its existing stored payment state',()=>{
  assert.deepEqual(filterReceivedPaymentRegisterStatus(rows,'SIMULATED_SUCCESS').map(row=>row.id),['completed']);
  assert.deepEqual(filterReceivedPaymentRegisterStatus(rows,'SIMULATED_INITIATED').map(row=>row.id),['initiated']);
  assert.deepEqual(filterReceivedPaymentRegisterStatus(rows,'recorded').map(row=>row.id),['recorded','recorded-null']);
  assert.deepEqual(filterReceivedPaymentRegisterStatus(rows,'all').map(row=>row.id),['completed','initiated','recorded','recorded-null']);
  assert.equal(matchesReceivedPaymentRegisterStatus(rows[0],'SIMULATED_SUCCESS'),true);
  assert.equal(matchesReceivedPaymentRegisterStatus(rows[0],'SIMULATED_INITIATED'),false);
});

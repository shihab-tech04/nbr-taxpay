import assert from 'node:assert/strict';
import test from 'node:test';
import {parseReceivedNoticeState,loadReceivedNoticeState,verifyReceivedNoticeMutation} from '../src/services/receivedPaymentNoticeState';

const stamp='2026-12-01T08:00:00Z';
const paymentId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const row={paymentId,eventId:paymentId+':allocation:1',allocationId:'a1',recipientTin:null,serviceCode:'ADVANCE_TAX',headId:'1',
 assessmentYear:'2026-27',amountMinor:1000,receiptReference:'REF',createdAt:stamp,isRead:false,acknowledgedAt:null,isDismissed:true,dismissedAt:stamp};
const page=(items:unknown[],total=items.length,offset=0,limit=100)=>({items,total,offset,limit,hasMore:offset+items.length<total});
test('strict independent state accepts dismissed and unread and rejects ambiguous data',()=>{
 assert.equal(parseReceivedNoticeState(row).isRead,false);
 assert.equal(parseReceivedNoticeState(row).isDismissed,true);
 for(const invalid of [{...row,isDismissed:undefined},{...row,dismissedAt:null},{...row,isRead:true},{...row,isDismissed:false}]){
   assert.throws(()=>parseReceivedNoticeState(invalid));
 }
});
test('independent state retains all validated payment rows and stable pagination',async()=>{
 const second={...row,eventId:paymentId+':allocation:2',allocationId:'a2',isDismissed:false,dismissedAt:null,isRead:true,acknowledgedAt:stamp};
 const result=await loadReceivedNoticeState(async()=>page([row,second]));
 assert.equal(result[0].isDismissed,true);
 assert.equal(result[1].isDismissed,false);
 assert.equal(result[1].isRead,true);
 await assert.rejects(loadReceivedNoticeState(async()=>page([row,row])));
 await assert.rejects(loadReceivedNoticeState(async()=>page([{...row,amountMinor:-1}])));
});
test('exact mutation confirmation is required',()=>{
 assert.equal(verifyReceivedNoticeMutation('dismiss',row.eventId,row).isRead,false);
 assert.throws(()=>verifyReceivedNoticeMutation('dismiss','wrong',row));
 assert.throws(()=>verifyReceivedNoticeMutation('mark-read',row.eventId,row));
 assert.equal(verifyReceivedNoticeMutation('mark-unread',row.eventId,row).isDismissed,true);
});

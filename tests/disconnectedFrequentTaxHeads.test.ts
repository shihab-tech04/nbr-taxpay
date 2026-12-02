import test from 'node:test';
import assert from 'node:assert/strict';
import {rankDisconnectedFrequentTaxHeads} from '../src/services/disconnectedFrequentTaxHeads';
import type {DisconnectedHeadHistoryRecord} from '../src/services/disconnectedFrequentTaxHeads';

const catalogue=new Map([[64,'16A'],[50,'16F'],[121,'50']]);
const row=(day:number,status:DisconnectedHeadHistoryRecord['status'],allocations:Array<[number|null,string|null]>)=>({
  status,
  createdAt:'2026-12-'+String(day).padStart(2,'0')+'T10:00:00.000Z',
  allocations:allocations.map(([headId,economicCode])=>({headId,economicCode})),
});

test('disconnected recommendations use only exact heads in completed payer history',()=>{
  const records=[
    row(1,'COMPLETED',[[64,'16A'],[64,'16A'],[50,'16F'],[121,'wrong'],[999,'16A'],[null,'16A']]),
    row(2,'COMPLETED',[[64,'16A'],[121,'50']]),
    row(3,'FAILED',[[50,'16F']]),
    row(4,'CANCELLED',[[999,'16A']]),
    row(5,'INITIATED',[[50,'16F']]),
  ];
  const ranked=rankDisconnectedFrequentTaxHeads(records,catalogue);
  assert.deepEqual(ranked,[ 
    {headId:64,lastUsedAt:'2026-12-02T10:00:00.000Z'},
    {headId:121,lastUsedAt:'2026-12-02T10:00:00.000Z'},
    {headId:50,lastUsedAt:'2026-12-01T10:00:00.000Z'},
  ]);
});

test('one completed disconnected payment is not enough to establish frequent heads',()=>{
  assert.deepEqual(rankDisconnectedFrequentTaxHeads([
    row(1,'COMPLETED',[[64,'16A']]),
    row(2,'FAILED',[[50,'16F']]),
    row(3,'CANCELLED',[[121,'50']]),
  ],catalogue),[]);
});

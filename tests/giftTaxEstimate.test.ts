import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateGiftTax, giftTaxBreakdown, parseGiftValue} from '../src/services/giftTaxEstimate';

test('Gift Tax estimate uses Tk 20,000 annual allowance and progressive source-document brackets', () => {
  assert.equal(estimateGiftTax(0), 0);
  assert.equal(estimateGiftTax(20000), 0);
  assert.equal(estimateGiftTax(20001), 0.05);
  assert.equal(estimateGiftTax(520000), 25000);
  assert.equal(estimateGiftTax(1520000), 125000);
  assert.equal(estimateGiftTax(2520000), 275000);
  assert.equal(estimateGiftTax(3520000), 425000);
  assert.equal(estimateGiftTax(4520000), 625000);
  assert.equal(estimateGiftTax(2500000), 272000);
});

test('Gift Tax amount input rejects fractional paisa, negatives and unsafe amounts', () => {
  assert.equal(parseGiftValue('2,500,000.50'), 2500000.5);
  for (const input of ['', '-1', '0', 'NaN', '1.001', '10abc', '90071992547409999']) {
    assert.equal(parseGiftValue(input), null, input);
  }
  assert.equal(estimateGiftTax(Number.POSITIVE_INFINITY), null);
  assert.equal(estimateGiftTax(-1), null);
});

test('R04 statutory breakdown reconciles every paisa with the existing sample estimate',()=>{
  const b=giftTaxBreakdown(2500000)!;
  assert.deepEqual(b.slabs,[
    {rate:5,taxableMinor:50000000,taxMinor:2500000},
    {rate:10,taxableMinor:100000000,taxMinor:10000000},
    {rate:15,taxableMinor:98000000,taxMinor:14700000},
    {rate:20,taxableMinor:0,taxMinor:0},
  ]);
  assert.equal(b.giftMinor,250000000);
  assert.equal(b.exemptMinor,2000000);
  assert.equal(b.taxableMinor,248000000);
  assert.equal(b.taxMinor,27200000);
  for(const value of [0,0.01,19999.99,20000,20000.01,20000.10,520000,520000.01,1520000,3520000,4520000,2500000.50,90071992547409]){
    const x=giftTaxBreakdown(value)!;
    assert.equal(x.giftMinor,x.exemptMinor+x.taxableMinor);
    assert.equal(x.taxableMinor,x.slabs.reduce((sum,s)=>sum+s.taxableMinor,0));
    assert.equal(x.taxMinor,x.slabs.reduce((sum,s)=>sum+s.taxMinor,0));
    assert.equal(estimateGiftTax(value),x.taxMinor/100);
    assert.ok(Number.isSafeInteger(x.taxMinor));
  }
});
test('R04 relationship exemption and annual allowance do not stack or silently assume verified prior gifts',()=>{
  const exempt=giftTaxBreakdown(2500000,true,520000)!;
  assert.equal(exempt.exemptMinor,250000000);
  assert.equal(exempt.taxableMinor,0);
  assert.equal(exempt.taxMinor,0);
  assert.ok(exempt.slabs.every(s=>s.taxableMinor===0&&s.taxMinor===0));
  const small=giftTaxBreakdown(10000)!;
  assert.equal(small.exemptMinor,1000000);
  assert.equal(small.taxMinor,0);
  const partial=giftTaxBreakdown(20000,false,10000)!;
  assert.equal(partial.exemptMinor,1000000);
  assert.equal(partial.taxableMinor,1000000);
  assert.equal(partial.taxMinor,50000);
  const next=giftTaxBreakdown(100000,false,520000)!;
  assert.equal(next.exemptMinor,0);
  assert.equal(next.slabs[0].taxableMinor,0);
  assert.equal(next.slabs[1].taxableMinor,10000000);
  assert.equal(next.taxMinor,1000000);
  assert.equal(giftTaxBreakdown(100,false,-1),null);
  assert.equal(giftTaxBreakdown(Infinity),null);
  assert.equal(giftTaxBreakdown(90071992547409,false,1),null);
});

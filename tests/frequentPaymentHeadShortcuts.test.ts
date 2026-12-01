import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveFrequentTooltipHeadId} from '../src/components/screens/FrequentPaymentHeadShortcuts';

test('keyboard focus wins over a stationary pointer hover while navigating shortcuts',()=>{
  assert.equal(resolveFrequentTooltipHeadId(107,57,'focus'),107);
});

test('a new pointer hover shows its tooltip and leaving restores the focused tooltip',()=>{
  assert.equal(resolveFrequentTooltipHeadId(107,57,'hover'),57);
  assert.equal(resolveFrequentTooltipHeadId(107,null,'focus'),107);
});

test('no hovered or focused shortcut means no active tooltip',()=>{
  assert.equal(resolveFrequentTooltipHeadId(null,null,'focus'),null);
});

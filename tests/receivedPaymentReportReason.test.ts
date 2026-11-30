import assert from 'node:assert/strict';
import test from 'node:test';
import {REPORT_REASONS,REPORT_DETAILS_MAX,buildReportReason} from '../src/services/receivedPaymentReportReason';
test('report reason selection is mandatory and optional details retain the existing reason contract',()=>{
 assert.equal(buildReportReason('','details alone'),null);
 assert.equal(buildReportReason('unknown',''),null);
 for(const option of REPORT_REASONS){
  assert.equal(buildReportReason(option.value,''),option.value);
  assert.equal(buildReportReason(option.value,'  extra  '),option.value+'\nextra');
  assert.ok(option.bn);
  assert.equal(buildReportReason(option.value,'a'.repeat(REPORT_DETAILS_MAX+1)),null);
 }
});

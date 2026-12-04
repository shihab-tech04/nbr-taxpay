import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankFrequentTaxHeads} from '../../src/services/paymentFrequentCategories.ts';
import {V11_SOURCE_HEADS,isV11HeadReviewBlocked} from '../../src/data/v11SourceHeads.ts';
const text=readFileSync(process.argv[2],'utf8');
const line=text.split(/\r?\n/).find(l=>l.startsWith('M02_RANKING_JSON:'));
assert(line,'Missing real disposable payer RPC response');
const groups=JSON.parse(line.slice('M02_RANKING_JSON:'.length));
const catalogue=new Map(V11_SOURCE_HEADS.filter(h=>h.map==='MAPPED'&&!isV11HeadReviewBlocked(h)&&(h.journey==='LIABILITY'||h.id===125)).map(h=>[h.id,h.codeEn]));
assert.equal(groups.length,2);
for(const {payer,rows} of groups){
  assert(['user2','user19'].includes(payer));
  assert(rows.length>=2);
  for(const row of rows){
    assert.equal(row.state,'SIMULATED');
    for(const a of row.allocations){
      assert.equal(typeof a.headId,'number');
      assert(Number.isSafeInteger(a.headId));
      assert.equal(a.headId,121);
      assert.equal(a.economicCode,'64');
    }
  }
  assert.deepEqual(rankFrequentTaxHeads(rows,catalogue).map(h=>h.headId),[121]);
  assert.deepEqual(rankFrequentTaxHeads(rows.slice(0,1),catalogue),[]);
  assert.deepEqual(rankFrequentTaxHeads(rows.map(row=>({...row,allocations:row.allocations.map(a=>({...a,headId:String(a.headId)}))})),catalogue),[]);
}
console.log('PASS: actual disposable RPC JSON -> existing ranking function, numeric IDs, both owners, eligibility and negative string-type regression');

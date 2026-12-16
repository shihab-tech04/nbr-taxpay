import test from 'node:test';
import assert from 'node:assert/strict';
import {fillHostedLoginIdentifier} from '../scripts/hosted-login-identifier.mjs';
import {resolveDemoUserIdFromTin} from '../src/data/sampleTinSuggestions';
import {testLoginTin} from './testLoginTin';

test('hosted login uses the exact 12-digit TIN for each of the 30 fictional account owners', async () => {
  const original=process.env.GITHUB_EVENT_NAME;
  try {
    process.env.GITHUB_EVENT_NAME='push';
    const dialog={getByLabel(label:string,options:{exact:boolean}){
      assert.equal(label,'TIN');
      assert.equal(options.exact,true);
      return {fill:async(value:string)=>{entered=value;}};
    }};
    let entered='';
    for(let n=1;n<=30;n++){
      const account='user'+n;
      entered='';
      await fillHostedLoginIdentifier(dialog,account);
      assert.match(entered,/^\d{12}$/);
      assert.equal(entered,testLoginTin(account));
      assert.equal(resolveDemoUserIdFromTin(entered),account);
    }
    for(const invalid of ['user01','user0','user31','other','']){
      entered='';
      await assert.rejects(fillHostedLoginIdentifier(dialog,invalid),/Unknown fictional/);
      assert.equal(entered,'');
    }
  } finally {
    if(original===undefined) delete process.env.GITHUB_EVENT_NAME;
    else process.env.GITHUB_EVENT_NAME=original;
  }
});

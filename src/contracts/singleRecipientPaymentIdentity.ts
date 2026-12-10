import {demoTaxpayerFixtureForTin} from '../data/demoTaxpayerCatalogue';
import {recordedAllocationJurisdiction,type RecordedAllocationJurisdiction} from './recordedAllocationJurisdiction';

/** Immutable NEW single-recipient simulation contract. Never use current
 * profile/fixture values to fill a historical record. Not an official TIN
 * lookup or permission proof. Version is opt-in at creation, not on retry. */
export type SingleRecipientSnapshot = RecordedAllocationJurisdiction & Readonly<{
  version:1;
  taxpayerTin:string;
  taxpayerName:string;
}>;

const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const validTin=(v:unknown):v is string=>typeof v==='string'&&/^\d{12,13}$/.test(v);
const validName=(v:unknown):v is string=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=256;
const has=(v:Record<string,unknown>,k:string)=>Object.prototype.hasOwnProperty.call(v,k);
const keys=['version','taxpayerTin','taxpayerName','jurisdictionSource','taxZone','taxRange','taxCircle'] as const;

export function makeSingleRecipientSnapshot(tin:string,name:string):SingleRecipientSnapshot {
  if(!validTin(tin)||!validName(name))throw Error('INVALID_SINGLE_RECIPIENT_IDENTITY');
  const fixture=demoTaxpayerFixtureForTin(tin);
  const jurisdiction=recordedAllocationJurisdiction(fixture
    ?{...fixture.jurisdiction,jurisdictionSource:'DEMO_FIXTURE'}
    :{jurisdictionSource:'UNAVAILABLE'});
  if(!jurisdiction)throw Error('INVALID_SINGLE_RECIPIENT_JURISDICTION');
  return {version:1,taxpayerTin:tin,taxpayerName:name,...jurisdiction};
}

/** Parse only what was recorded; do not re-read a profile or fixture. */
export function parseSingleRecipientSnapshot(v:unknown):SingleRecipientSnapshot|null {
  if(!object(v)||v.version!==1||!validTin(v.taxpayerTin)||!validName(v.taxpayerName)||
     Object.keys(v).some(k=>!(keys as readonly string[]).includes(k)))return null;
  const jurisdiction=recordedAllocationJurisdiction(v);
  if(jurisdiction&&[jurisdiction.taxZone,jurisdiction.taxRange,jurisdiction.taxCircle].some(x=>x?.includes(',')))return null;
  return jurisdiction?{version:1,taxpayerTin:v.taxpayerTin,taxpayerName:v.taxpayerName,...jurisdiction}:null;
}
export function singleRecipientFields(s:SingleRecipientSnapshot) {
  return {recipientIdentitySnapshot:s,taxpayerTin:s.taxpayerTin,taxpayerName:s.taxpayerName,
    taxZone:s.taxZone??'—',taxCircle:s.taxCircle??'—',...(s.taxRange?{taxRange:s.taxRange}:{})};
}

function equal(a:SingleRecipientSnapshot,b:SingleRecipientSnapshot):boolean{
  return keys.every(k=>a[k]===b[k]);
}
function matchingFields(row:Record<string,unknown>,s:SingleRecipientSnapshot):boolean{
  return row.taxpayerTin===s.taxpayerTin&&row.taxpayerName===s.taxpayerName&&
    row.taxZone===(s.taxZone??'—')&&row.taxCircle===(s.taxCircle??'—')&&
    (s.taxRange===undefined?!has(row,'taxRange'):row.taxRange===s.taxRange);
}
export function hasSingleRecipientSnapshot(d:Record<string,unknown>):boolean{
  return has(d,'recipientIdentitySnapshot')||
    (object(d.receiptSnapshot)&&has(d.receiptSnapshot,'recipientIdentitySnapshot'));
}
export function readSingleRecipientSnapshot(d:Record<string,unknown>):SingleRecipientSnapshot|null{
  if(!object(d.receiptSnapshot)||has(d,'allocations')||has(d,'jurisdictionContractVersion')||
     d.combinedPayment===true||has(d.receiptSnapshot,'allocationItems')||
     typeof d.receiptSnapshot.paymentCategory!=='string'||!d.receiptSnapshot.paymentCategory||
     d.receiptSnapshot.paymentCategory==='TRAVEL_TAX'||!Array.isArray(d.lines)||!d.lines.length||
     !Array.isArray(d.receiptSnapshot.items)||!d.receiptSnapshot.items.length)return null;
  const a=parseSingleRecipientSnapshot(d.recipientIdentitySnapshot);
  const b=parseSingleRecipientSnapshot(d.receiptSnapshot.recipientIdentitySnapshot);
  return a&&b&&equal(a,b)&&matchingFields(d,a)&&matchingFields(d.receiptSnapshot,a)&&
    d.lines.every(line=>object(line)&&(!has(line,'taxpayerTin')||line.taxpayerTin===a.taxpayerTin))?a:null;
}
export function singleRecipientReadbackMatches(expected:Record<string,unknown>,actual:Record<string,unknown>):boolean{
  if(!hasSingleRecipientSnapshot(expected))return !hasSingleRecipientSnapshot(actual);
  const a=readSingleRecipientSnapshot(expected),b=readSingleRecipientSnapshot(actual);
  return Boolean(a&&b&&equal(a,b));
}

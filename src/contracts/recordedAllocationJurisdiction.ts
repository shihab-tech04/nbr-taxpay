/** Optional v1 jurisdiction metadata on synthetic payment allocations. Values
 * are payment-time fixture snapshots, never official TIN or tax-office proof. */
export type RecordedAllocationJurisdiction = Readonly<{
  jurisdictionSource: 'DEMO_FIXTURE' | 'UNAVAILABLE';
  taxZone?: string;
  taxRange?: string;
  taxCircle?: string;
}>;
const keys = ['taxZone','taxRange','taxCircle'] as const;
const field = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 256 && v.trim() === v && v.length > 0 && v !== '—';

export function recordedAllocationJurisdiction(raw: unknown): RecordedAllocationJurisdiction | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string,unknown>;
  if (r.jurisdictionSource === 'UNAVAILABLE')
    return keys.every(k => r[k] === undefined) ? {jurisdictionSource:'UNAVAILABLE'} : null;
  if (r.jurisdictionSource !== 'DEMO_FIXTURE' || !keys.every(k => field(r[k]))) return null;
  return {jurisdictionSource:'DEMO_FIXTURE',taxZone:r.taxZone as string,
    taxRange:r.taxRange as string,taxCircle:r.taxCircle as string};
}

export function equalRecordedAllocationJurisdiction(a:unknown,b:unknown): boolean {
  const left=recordedAllocationJurisdiction(a),right=recordedAllocationJurisdiction(b);
  return left!==null && right!==null && left.jurisdictionSource===right.jurisdictionSource &&
    keys.every(k=>left[k]===right[k]);
}

/** The stored row must preserve both the raw allocation and the same printed
 * allocation. Legacy requests are not rewritten and retain their exact key. */
export function recordedJurisdictionReadbackMatches(expected:Record<string,unknown>, actual:Record<string,unknown>):boolean {
  if(expected.jurisdictionContractVersion===undefined)return actual.jurisdictionContractVersion===undefined;
  if(expected.jurisdictionContractVersion!==1||actual.jurisdictionContractVersion!==1)return false;
  const items=(d:Record<string,unknown>)=>{
    const s=d.receiptSnapshot as Record<string,unknown>|undefined;
    return Array.isArray(d.allocations)&&Array.isArray(s?.allocationItems)
      ?{raw:d.allocations,view:s.allocationItems}:null;
  };
  const e=items(expected),a=items(actual);
  if(!e||!a||!e.raw.length||e.raw.length!==e.view.length||
     e.raw.length!==a.raw.length||e.raw.length!==a.view.length)return false;
  return e.raw.every((r,i)=>{
    const rows=[r,e.view[i],a.raw[i],a.view[i]];
    if(rows.some(x=>!x||typeof x!=='object'||Array.isArray(x)))return false;
    const rr=rows as Record<string,unknown>[];
    return typeof rr[0].allocationId==='string'&&rr[0].allocationId.length>0&&
      typeof rr[0].taxpayerTin==='string'&&rr[0].taxpayerTin.length>0&&
      rr.every(x=>x.allocationId===rr[0].allocationId&&x.taxpayerTin===rr[0].taxpayerTin&&
        equalRecordedAllocationJurisdiction(rr[0],x));
  });
}

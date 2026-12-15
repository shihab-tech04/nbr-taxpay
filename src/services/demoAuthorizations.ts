import { DEMO_USERS, getDemoUser, type DemoUserId } from '../data/demoUsers';

/** Only for the ten fictional browser-preview profiles; never an identity or financial permission. */
export type DemoAuthorizationStatus = 'PENDING' | 'CODE_ISSUED' | 'ACTIVE' | 'DENIED' | 'REVOKED' | 'CANCELLED';
export type DemoAuthorization = {
  id: string;
  payerId: DemoUserId;
  taxpayerId: DemoUserId;
  status: DemoAuthorizationStatus;
  requestedAt: number;
  consentCode: string;
  codeExpiresAt: number;
  confirmedAt: number | null;
  activeUntil: number | null;
  attempts: number;
  revokedAt: number | null;
  codeSentAt?:number|null;
  codeResends?:number;
  /** Actors who hid the preserved demo audit row from their own request list. */
  deletedBy?:DemoUserId[];
};

export const AUTH_WINDOW_MS = 15 * 60 * 1000;
export const DEMO_AUTH_STORAGE_KEY = 'taxpay-synthetic-authorizations-v1';
const DEMO_AUTH_EVENT = 'taxpay-demo-authorizations-updated';
const ids = Object.keys(DEMO_USERS) as DemoUserId[];
const isId = (s: unknown): s is DemoUserId => typeof s === 'string' && Boolean(getDemoUser(s));
const isRecord = (v: unknown): v is DemoAuthorization => {
  if (!v || typeof v !== 'object') return false;
  const r = v as Partial<DemoAuthorization>;
  return typeof r.id === 'string' && isId(r.payerId) && isId(r.taxpayerId) && r.payerId !== r.taxpayerId &&
    ['PENDING', 'CODE_ISSUED', 'ACTIVE', 'DENIED', 'REVOKED', 'CANCELLED'].includes(String(r.status)) &&
    typeof r.requestedAt === 'number' && typeof r.codeExpiresAt === 'number' &&
    typeof r.consentCode === 'string' && /^(?:\d{4}|\d{6})$/.test(r.consentCode) &&
    (r.confirmedAt === null || typeof r.confirmedAt === 'number') &&
    (r.activeUntil === null || typeof r.activeUntil === 'number') &&
    typeof r.attempts === 'number' && (r.revokedAt === null || typeof r.revokedAt === 'number')&&
    (r.codeSentAt===undefined||r.codeSentAt===null||typeof r.codeSentAt==='number')&&
    (r.codeResends===undefined||Number.isSafeInteger(r.codeResends)&&r.codeResends>=0)&&
    (r.deletedBy===undefined||(Array.isArray(r.deletedBy)&&r.deletedBy.every(isId)&&new Set(r.deletedBy).size===r.deletedBy.length));
};

export function effectiveAuthorizationStatus(record: DemoAuthorization, now = Date.now()): DemoAuthorizationStatus | 'EXPIRED' {
  if ((record.status === 'PENDING'||record.status==='CODE_ISSUED') && now >= record.codeExpiresAt) return 'EXPIRED';
  if (record.status === 'ACTIVE' && (!record.activeUntil || now >= record.activeUntil)) return 'EXPIRED';
  return record.status;
}

export function userIdForDemoTin(raw: string): DemoUserId | null {
  const tin = raw.replace(/\s/g, '');
  return ids.find(id => DEMO_USERS[id].tin === tin) ?? null;
}

export function generateDemoOtp(): string {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String(100000 + (values[0] % 900000));
}

function generateDemoRecordId(): string {
  const values = new Uint32Array(2);
  crypto.getRandomValues(values);
  return `sim-auth-${Date.now().toString(36)}-${values[0].toString(36)}${values[1].toString(36)}`;
}

export function requestDemoAuthorization(
  records: DemoAuthorization[], payerId: DemoUserId, taxpayerId: DemoUserId,
  code: string, now = Date.now(), recordId: string = generateDemoRecordId()
): DemoAuthorization[] {
  if (payerId === taxpayerId) throw new Error('You cannot request authorization from yourself.');
  if (!/^(?:\d{4}|\d{6})$/.test(code)) throw new Error('A four- or six-digit code is required.');
  if (records.some(r => r.payerId === payerId && r.taxpayerId === taxpayerId &&
    ['PENDING', 'CODE_ISSUED', 'ACTIVE'].includes(effectiveAuthorizationStatus(r, now)))) {
    throw new Error('An active authorization or pending request already exists for this taxpayer.');
  }
  return [{ id: recordId, payerId, taxpayerId, status: 'PENDING', requestedAt: now,
    consentCode: code, codeExpiresAt: now + AUTH_WINDOW_MS, confirmedAt: null,
    activeUntil: null, attempts: 0, revokedAt: null }, ...records];
}

export function approveDemoAuthorization(
  records: DemoAuthorization[], taxpayerId: DemoUserId, recordId: string,
  inputCode: string, now = Date.now()
): DemoAuthorization[] {
  const record = records.find(r => r.id === recordId);
  if (!record || record.taxpayerId !== taxpayerId || !['PENDING','CODE_ISSUED'].includes(effectiveAuthorizationStatus(record, now)))
    throw new Error('This request is no longer available.');
  return records.map(r => r.id !== recordId ? r :
    inputCode.trim() === r.consentCode
      ? {...r, status: 'ACTIVE', confirmedAt: now, activeUntil: now + AUTH_WINDOW_MS, consentCode: '000000'}
      : {...r, attempts: r.attempts + 1, status: r.attempts >= 2 ? 'DENIED' : r.status});
}

export function revokeDemoAuthorization(
  records: DemoAuthorization[], taxpayerId: DemoUserId, recordId: string, now = Date.now()
): DemoAuthorization[] {
  const record = records.find(r => r.id === recordId);
  if (!record || record.taxpayerId !== taxpayerId || effectiveAuthorizationStatus(record, now) !== 'ACTIVE')
    throw new Error('Only the authorizing taxpayer can remove an active authorization.');
  return records.map(r => r.id === recordId ? {...r, status: 'REVOKED', revokedAt: now} : r);
}

export function declineDemoAuthorization(
  records: DemoAuthorization[], taxpayerId: DemoUserId, recordId: string, now = Date.now()
): DemoAuthorization[] {
  const record = records.find(r => r.id === recordId);
  if (!record || record.taxpayerId !== taxpayerId || !['PENDING','CODE_ISSUED'].includes(effectiveAuthorizationStatus(record, now)))
    throw new Error('Only the taxpayer can decline a pending request.');
  return records.map(r => r.id === recordId ? {...r, status: 'DENIED', consentCode: '000000'} : r);
}

/** Local UX counterpart to the existing taxpayer-accepts / requester-confirms sequence. */
export function issueDemoAuthorizationCode(records:DemoAuthorization[],taxpayerId:DemoUserId,recordId:string,
 code:string,now=Date.now()):DemoAuthorization[]{
 const record=records.find(item=>item.id===recordId);
 if(!record||record.taxpayerId!==taxpayerId||effectiveAuthorizationStatus(record,now)!=='PENDING'||!/^\d{4}$/.test(code))
  throw Error('This request is no longer available.');
 return records.map(item=>item.id!==recordId?item:{...item,status:'CODE_ISSUED',consentCode:code,
  codeSentAt:now,codeResends:0,codeExpiresAt:now+AUTH_WINDOW_MS});
}

export function resendDemoAuthorizationCode(records:DemoAuthorization[],payerId:DemoUserId,recordId:string,
 code:string,now=Date.now()):DemoAuthorization[]{
 const record=records.find(item=>item.id===recordId);
 const resends=record?.codeResends??0;
 if(!record||record.payerId!==payerId||effectiveAuthorizationStatus(record,now)!=='CODE_ISSUED'||
  !/^\d{4}$/.test(code)||resends>=3||(record.codeSentAt!==undefined&&record.codeSentAt!==null&&now-record.codeSentAt<60000))
  throw Error('A new code cannot be issued yet.');
 return records.map(item=>item.id!==recordId?item:{...item,consentCode:code,codeSentAt:now,
  codeResends:resends+1,codeExpiresAt:now+AUTH_WINDOW_MS,attempts:0});
}

export function cancelDemoAuthorization(records:DemoAuthorization[],actorId:DemoUserId,recordId:string,now=Date.now()):DemoAuthorization[]{
 const record=records.find(item=>item.id===recordId);
 if(!record||![record.payerId,record.taxpayerId].includes(actorId))
  throw Error('This authorization cannot be removed.');
 return records.map(item=>item.id!==recordId?item:{...item,
  status:item.status==='ACTIVE'?'REVOKED':
   item.status==='PENDING'||item.status==='CODE_ISSUED'?'CANCELLED':item.status,
  deletedBy:[...new Set([...(item.deletedBy??[]),actorId])],
  ...(item.status==='ACTIVE'?{revokedAt:now}:{}),
  ...(item.status==='PENDING'||item.status==='CODE_ISSUED'?{consentCode:'000000'}:{})});
}

// Browser storage is used only to let user1–user30 demonstrate switching roles
// in the same browser. It is never used for SQL/ACS/ledger authorization.
export function loadDemoAuthorizations(): DemoAuthorization[] {
  try {
    const stored = JSON.parse(window.localStorage.getItem(DEMO_AUTH_STORAGE_KEY) || '[]');
    return Array.isArray(stored) ? stored.filter(isRecord) : [];
  } catch { return []; }
}
export function saveDemoAuthorizations(records: DemoAuthorization[]): void {
  window.localStorage.setItem(DEMO_AUTH_STORAGE_KEY, JSON.stringify(records));
  window.dispatchEvent(new Event(DEMO_AUTH_EVENT));
}
export function subscribeDemoAuthorizations(update: () => void): () => void {
  window.addEventListener('storage', update);
  window.addEventListener(DEMO_AUTH_EVENT, update);
  return () => { window.removeEventListener('storage', update); window.removeEventListener(DEMO_AUTH_EVENT, update); };
}

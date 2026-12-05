import type {AccountActivityItem} from './accountActivity';
export const ACTIVITY_PAGE_SIZE=60;
export type AccountActivityCursor={occurredAt:string;id:string};
export type AccountActivityPage={rows:AccountActivityItem[];nextCursor:AccountActivityCursor|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timestamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
function validCursor(cursor:AccountActivityCursor):boolean{
  return typeof cursor.id==='string'&&uuid.test(cursor.id)&&typeof cursor.occurredAt==='string'&&
    timestamp.test(cursor.occurredAt)&&Number.isFinite(Date.parse(cursor.occurredAt));
}
export function activityCursorFilter(cursor:AccountActivityCursor):string{
  if(!validCursor(cursor))throw Error('Invalid account activity cursor');
  return `occurred_at.lt.${cursor.occurredAt},and(occurred_at.eq.${cursor.occurredAt},id.lt.${cursor.id})`;
}
export function buildActivityPage(input:unknown,ownerUid:string,cursor:AccountActivityCursor|null,
  safe:(type:string,route:string|null)=>boolean):AccountActivityPage{
  if(!Array.isArray(input)||input.length>ACTIVITY_PAGE_SIZE+1)throw Error('Invalid account activity response');
  const ids=new Set<string>();
  const rows=input as AccountActivityItem[];
  for(const row of rows){
    if(!row||row.owner_uid!==ownerUid||!validCursor({id:row.id,occurredAt:row.occurred_at})||
      !safe(row.event_type,row.route)||ids.has(row.id)||row.id===cursor?.id)
      throw Error('Unexpected account activity record.');
    ids.add(row.id);
  }
  const visible=rows.slice(0,ACTIVITY_PAGE_SIZE);
  const last=visible[visible.length-1];
  return {rows:visible,nextCursor:rows.length>ACTIVITY_PAGE_SIZE&&last?{occurredAt:last.occurred_at,id:last.id}:null};
}

import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

test('disconnected correction history is scoped to the current demo owner and local Retry reloads it',()=>{
  const source=readFileSync('src/components/screens/CorrectionRequests.tsx','utf8');
  assert.ok(source.includes('const [localCaseSnapshot,setLocalCaseSnapshot]=useState<{owner:string|null;rows:PreviewCorrectionRecord[];error:boolean}>({owner:null,rows:[],error:false});'));
  assert.ok(source.includes('const localCaseOwner=disconnectedMode?demoUser?.id??null:null;'));
  assert.ok(source.includes('const localCaseSnapshotCurrent=Boolean(localCaseOwner)&&localCaseSnapshot.owner===localCaseOwner;'));
  assert.ok(source.includes('const localCaseRecords=localCaseSnapshotCurrent?localCaseSnapshot.rows:[];'));
  assert.ok(source.includes('const localHistoryError=localCaseSnapshotCurrent&&localCaseSnapshot.error;'));
  assert.ok(source.includes('},[disconnectedMode,demoUser?.id,historyRetry]);'));
  assert.ok(source.includes('setLocalCaseSnapshot({owner:demoUser.id,rows:refreshed,error:false});'));
  assert.ok(!source.includes('setLocalCaseRecords'));
  assert.ok(!source.includes('setLocalHistoryError'));
});

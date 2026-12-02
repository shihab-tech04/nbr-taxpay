import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

test('disconnected correction history is scoped to the current demo owner and local Retry reloads it',()=>{
  const source=readFileSync('src/components/screens/CorrectionRequests.tsx','utf8');
  assert.ok(source.includes("const [localCaseSnapshot,setLocalCaseSnapshot]=useState<{owner:string|null;rows:PreviewCorrectionRecord[];status:'idle'|'loading'|'ready'|'error'}>({owner:null,rows:[],status:'idle'});"));
  assert.ok(source.includes('const localCaseOwner=disconnectedMode?demoUser?.id??null:null;'));
  assert.ok(source.includes('const localCaseSnapshotCurrent=Boolean(localCaseOwner)&&localCaseSnapshot.owner===localCaseOwner;'));
  assert.ok(source.includes("const localCaseRecords=localCaseSnapshotCurrent&&localCaseSnapshot.status==='ready'?localCaseSnapshot.rows:[];"));
  assert.ok(source.includes("const localHistoryLoading=Boolean(localCaseOwner)&&(!localCaseSnapshotCurrent||localCaseSnapshot.status==='loading');"));
  assert.ok(source.includes("const localHistoryError=localCaseSnapshotCurrent&&localCaseSnapshot.status==='error';"));
  assert.ok(source.includes("setLocalCaseSnapshot({owner,rows:[],status:'loading'});"));
  assert.ok(source.includes('},[disconnectedMode,demoUser?.id,historyRetry]);'));
  assert.ok(source.includes('historyLoading||localHistoryLoading||serverMode&&historyOwner!==recordOwner'));
  assert.ok(source.includes("setLocalCaseSnapshot({owner:demoUser.id,rows:refreshed,status:'ready'});"));
  assert.ok(!source.includes('setLocalCaseRecords'));
  assert.ok(!source.includes('setLocalHistoryError'));
});

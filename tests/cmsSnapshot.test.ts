import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCmsSnapshot } from '../src/services/cmsSnapshot';

test('concurrent initial reads and remounts share one published snapshot', async () => {
  let reads = 0;
  const cms = createCmsSnapshot(async () => ++reads, () => true);
  assert.deepEqual(await Promise.all(Array.from({ length: 100 }, () => cms.read())), Array(100).fill(1));
  for (let count = 0; count < 100; count++) {
    const unsubscribe = cms.subscribe(() => assert.fail('Remount emitted a new snapshot'));
    assert.equal(await cms.read(), 1);
    unsubscribe();
  }
  assert.equal(reads, 1);
});

test('duplicate notices share a read and older in-flight content never replaces a new publication', async () => {
  const requests: Array<(data: string) => void> = [];
  const received: string[] = [];
  const cms = createCmsSnapshot(() => new Promise<string>(resolve => requests.push(resolve)), () => true);
  const unsubscribe = cms.subscribe(value => received.push(value));
  const pending = cms.read();
  cms.invalidate(2);
  cms.invalidate(1);
  cms.invalidate(2);
  assert.equal(requests.length, 1);
  requests[0]('old content');
  await Promise.resolve();
  assert.equal(requests.length, 2);
  requests[1]('new content');
  assert.equal(await pending, 'new content');
  assert.deepEqual(received, ['new content']);
  cms.invalidate(2);
  assert.equal(requests.length, 2);
  unsubscribe();
});

test('quota cooldown preserves the last snapshot without retrying on ordinary reads', async () => {
  let reads = 0;
  let allowed = true;
  const cms = createCmsSnapshot(async () => ++reads, () => allowed);
  const unsubscribe = cms.subscribe(() => {});
  assert.equal(await cms.read(), 1);
  allowed = false;
  cms.invalidate(5);
  await assert.rejects(cms.read(), /temporarily unavailable/);
  allowed = true;
  assert.equal(await cms.read(), 1);
  assert.equal(reads, 1);
  cms.invalidate(6);
  assert.equal(await cms.read(), 2);
  unsubscribe();
});

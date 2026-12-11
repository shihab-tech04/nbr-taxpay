import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const fixtures = [
  ['taxpayer-dashboard-preview.html','taxpayer_home','2188bfd04a2985705bcc5ecebf9b22f89ebf0eec723a4f84bfd534847b1a078b'],
  ['travel-tax-ui-preview.html','travel','505cf4fc099f8795c2375393304fc991d69faba7e6c5e2a945069d96cc7ad5c3'],
] as const;
for (const [name,route,hash] of fixtures) {
  test(`Preserve ${name} privately and retain its safe canonical bookmark`, () => {
    const archived = readFileSync(`tests/fixtures/legacy-prototypes/${name}`);
    assert.equal(createHash('sha256').update(archived).digest('hex'),hash);
    const shim = readFileSync(`public/${name}`,'utf8');
    assert.ok(shim.includes(`http-equiv="refresh" content="0; url=./?action=${route}"`));
    assert.ok(shim.includes(`href="./?action=${route}"`));
    assert.doesNotMatch(shim,/<script|DESIGN PREVIEW|DEMO-TX-|TEST123456|https?:\/\//i);
  });
}

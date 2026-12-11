import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { UI_STRINGS } from '../src/services/localization.ts';

const source = (path: string) => new URL(`../src/${path}`, import.meta.url);

test('audit surfaces do not claim unverified immutability or cryptographic integrity', async () => {
  assert.equal(existsSync(source('components/screens/ParityRegisterModal.tsx')), false, 'Unreachable ParityRegisterModal must stay retired');
  assert.equal(existsSync(source('components/screens/ArchitectureView.tsx')), false, 'Redundant ArchitectureView must stay retired');
  const copy = await readFile(source('data/taxOntologyData.ts'), 'utf8');
  assert.doesNotMatch(copy, /Immutable Audit Register|SHA-256 Hashed Logs|Cryptographically hashed immutable|timestamped in the immutable audit register/i);
  assert.match(copy, /Actions appear in an in-memory log/);
});

test('audit demonstration disclosure is available in English and Bengali', () => {
  for (const language of ['en', 'bn'] as const) {
    assert.ok(UI_STRINGS[language].auditDemoTitle);
    assert.ok(UI_STRINGS[language].auditDemoStatus);
    assert.ok(UI_STRINGS[language].auditDemoDetail);
  }
  assert.match(UI_STRINGS.en.auditDemoDetail, /in-memory|illustrative/i);
  assert.match(UI_STRINGS.bn.auditDemoDetail, /মেমোরিতে|উদাহরণমূলক/);
});

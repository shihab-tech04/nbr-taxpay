import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { UI_STRINGS } from '../src/services/localization.ts';

const source = (path: string) => new URL(`../src/${path}`, import.meta.url);

test('retired audit, parity, architecture, and ontology surfaces stay absent', () => {
  assert.equal(existsSync(source('components/screens/ParityRegisterModal.tsx')), false, 'Unreachable ParityRegisterModal must stay retired');
  assert.equal(existsSync(source('components/screens/ArchitectureView.tsx')), false, 'Redundant ArchitectureView must stay retired');
  assert.equal(existsSync(source('components/screens/OntologyView.tsx')), false, 'Unreachable OntologyView must stay retired');
  assert.equal(existsSync(source('data/taxOntologyData.ts')), false, 'Dead taxOntologyData must stay retired');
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

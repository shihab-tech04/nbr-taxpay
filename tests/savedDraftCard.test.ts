import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('DashboardPaymentDrafts renders reusable SavedDraftCard cards without cramped table columns', () => {
  const draftsSource = readFileSync('src/components/screens/DashboardPaymentDrafts.tsx', 'utf8');
  const cardSource = readFileSync('src/components/ui/SavedDraftCard.tsx', 'utf8');

  assert.match(draftsSource, /import \{ SavedDraftCard \} from '\.\.\/ui\/SavedDraftCard'/);
  assert.match(draftsSource, /data-testid="dashboard-draft-cards"/);
  assert.match(draftsSource, /<SavedDraftCard/);
  assert.doesNotMatch(draftsSource, /TaxPayTransactionGrid/);
  assert.doesNotMatch(draftsSource, /TaxPayUnifiedTableSection/);
  assert.doesNotMatch(draftsSource, /TaxPayAssessmentYearFilter/);
  assert.doesNotMatch(draftsSource, /dashboard-draft-table/);
  assert.doesNotMatch(draftsSource, /Not recorded/);
  assert.doesNotMatch(draftsSource, /Not paid/);

  assert.match(cardSource, /data-draft-id=\{draftId\}/);
  assert.match(cardSource, /onContinue/);
  assert.match(cardSource, /onRequestDelete/);
  assert.match(cardSource, /onConfirmDelete/);
  assert.match(cardSource, /onCancelDelete/);
});

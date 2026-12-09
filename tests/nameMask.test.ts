import test from 'node:test';
import assert from 'node:assert/strict';
import { maskDisplayName, maskLookupDisplayName } from '../src/utils/nameMask';

test('maskDisplayName reveals first 2 and last 2 graphemes with one * per intermediate grapheme', () => {
  assert.equal(maskDisplayName('Shihab'), 'Sh**ab');
  assert.equal(maskDisplayName('Abdullah'), 'Ab****ah');
  assert.equal(maskDisplayName('Rahman'), 'Ra**an');
  assert.equal(maskDisplayName('User 1'), 'Us** 1');
  assert.equal(maskDisplayName('User 2'), 'Us** 2');
  assert.equal(maskDisplayName('User 10'), 'Us***10');
  assert.equal(maskDisplayName('John Doe'), 'Jo****oe');
});

test('maskDisplayName preserves Unicode / Bengali grapheme clusters safely (with and without Intl.Segmenter)', () => {
  assert.equal(maskDisplayName('ইউজার 1'), 'ইউ** 1');
  assert.equal(maskDisplayName('ইউজার ১০'), 'ইউ***১০');
  // 3 Bengali grapheme clusters -> fail-closed
  assert.equal(maskDisplayName('আরিফ'), '****');

  const originalSegmenter = Intl.Segmenter;
  try {
    // Verify fallback cluster splitter when Intl.Segmenter is unavailable
    Object.defineProperty(Intl, 'Segmenter', { value: undefined, configurable: true, writable: true });
    assert.equal(maskDisplayName('ইউজার 1'), 'ইউ** 1');
    assert.equal(maskDisplayName('ইউজার ১০'), 'ইউ***১০');
    assert.equal(maskDisplayName('আরিফ'), '****');
    assert.equal(maskDisplayName('Shihab'), 'Sh**ab');
  } finally {
    Object.defineProperty(Intl, 'Segmenter', { value: originalSegmenter, configurable: true, writable: true });
  }
});

test('maskDisplayName fails closed for short names and returns empty for blank inputs', () => {
  assert.equal(maskDisplayName(''), '');
  assert.equal(maskDisplayName('   '), '');
  assert.equal(maskDisplayName(null), '');
  assert.equal(maskDisplayName('Abcd'), '****');
  assert.equal(maskDisplayName('Ali'), '****');
  assert.equal(maskDisplayName('A'), '****');
});

test('maskLookupDisplayName keeps explicit not-provided placeholders readable', () => {
  assert.equal(maskLookupDisplayName('Not provided'), 'Not provided');
  assert.equal(maskLookupDisplayName('দেওয়া হয়নি'), 'দেওয়া হয়নি');
  assert.equal(maskLookupDisplayName('User 1'), 'Us** 1');
});

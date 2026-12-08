import test from 'node:test';
import assert from 'node:assert/strict';
import { maskDisplayName, maskLookupDisplayName } from '../src/utils/nameMask';

test('maskDisplayName reveals first 2 and last 2 graphemes for names longer than 4 graphemes', () => {
  assert.equal(maskDisplayName('User 1'), 'Us** 1');
  assert.equal(maskDisplayName('User 2'), 'Us** 2');
  assert.equal(maskDisplayName('User 10'), 'Us***10');
  assert.equal(maskDisplayName('John Doe'), 'Jo****oe');
});

test('maskDisplayName preserves Unicode / Bengali grapheme clusters safely', () => {
  assert.equal(maskDisplayName('ইউজার 1'), 'ইউ** 1');
  assert.equal(maskDisplayName('ইউজার ১০'), 'ইউ***১০');
  // 3 Bengali grapheme clusters -> fail-closed
  assert.equal(maskDisplayName('আরিফ'), '****');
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

test('approved examples and already-masked display names remain stable', () => {
  for (const [name, masked] of [['Shihab','Sh**ab'],['Abdullah','Ab****ah'],['Rahman','Ra**an']]) {
    assert.equal(maskLookupDisplayName(name), masked);
    assert.equal(maskLookupDisplayName(masked), masked);
  }
});

test('without Intl.Segmenter, ASCII remains readable but Unicode fails closed', () => {
  const original = Object.getOwnPropertyDescriptor(Intl, 'Segmenter')!;
  try {
    Object.defineProperty(Intl, 'Segmenter', { ...original, value: undefined });
    assert.equal(maskDisplayName('Shihab'), 'Sh**ab');
    assert.equal(maskDisplayName('ইউজার ১০'), '****');
  } finally {
    Object.defineProperty(Intl, 'Segmenter', original);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { maskDisplayName, maskLookupDisplayName, segmentGraphemes } from '../src/utils/nameMask';

test('maskDisplayName reveals first 2 and last 2 graphemes with one * per intermediate grapheme', () => {
  assert.equal(maskDisplayName('Shihab'), 'Sh**ab');
  assert.equal(maskDisplayName('Abdullah'), 'Ab****ah');
  assert.equal(maskDisplayName('Rahman'), 'Ra**an');
  assert.equal(maskDisplayName('User 1'), 'Us** 1');
  assert.equal(maskDisplayName('User 2'), 'Us** 2');
  assert.equal(maskDisplayName('User 10'), 'Us***10');
  assert.equal(maskDisplayName('John Doe'), 'Jo****oe');
});

test('maskDisplayName preserves Unicode / Bengali grapheme clusters and conjuncts safely (with and without Intl.Segmenter)', () => {
  assert.equal(maskDisplayName('ইউজার 1'), 'ইউ** 1');
  assert.equal(maskDisplayName('ইউজার ১০'), 'ইউ***১০');
  // 3 Bengali grapheme clusters -> fail-closed
  assert.equal(maskDisplayName('আরিফ'), '****');
  // Bengali conjuncts at beginning, middle, and end (exact 5/6 grapheme counts)
  assert.equal(maskDisplayName('ক্ষAbcd'), 'ক্ষA*cd');
  assert.equal(maskDisplayName('ক্কAbcd'), 'ক্কA*cd');
  assert.equal(maskDisplayName('Abক্ষcd'), 'Ab*cd');
  assert.equal(maskDisplayName('Abcdক্ষ'), 'Ab*dক্ষ');
  assert.equal(maskDisplayName('সাঞ্জিদা'), '****');
  assert.equal(maskDisplayName('সাঞ্জিদা হক'), 'সাঞ্জি**হক');
  assert.equal(maskDisplayName('আক্কাস'), '****');
  // Emoji skin-tone modifier, ZWJ sequence, and flag pairs
  assert.equal(maskDisplayName('🇧🇩Abcd'), '🇧🇩A*cd');
  assert.equal(maskDisplayName('👨‍👩‍👧Abcd'), '👨‍👩‍👧A*cd');
  assert.equal(maskDisplayName('👍🏽Abcd'), '👍🏽A*cd');

  const originalSegmenter = Intl.Segmenter;
  try {
    // Verify fallback cluster splitter when Intl.Segmenter is unavailable
    Object.defineProperty(Intl, 'Segmenter', { value: undefined, configurable: true, writable: true });
    assert.equal(maskDisplayName('ইউজার 1'), 'ইউ** 1');
    assert.equal(maskDisplayName('ইউজার ১০'), 'ইউ***১০');
    assert.equal(maskDisplayName('আরিফ'), '****');
    assert.equal(maskDisplayName('Shihab'), 'Sh**ab');
    assert.equal(maskDisplayName('ক্ষAbcd'), 'ক্ষA*cd');
    assert.equal(maskDisplayName('ক্কAbcd'), 'ক্কA*cd');
    assert.equal(maskDisplayName('Abক্ষcd'), 'Ab*cd');
    assert.equal(maskDisplayName('Abcdক্ষ'), 'Ab*dক্ষ');
    assert.equal(maskDisplayName('সাঞ্জিদা'), '****');
    assert.equal(maskDisplayName('সাঞ্জিদা হক'), 'সাঞ্জি**হক');
    assert.equal(maskDisplayName('আক্কাস'), '****');
    assert.equal(maskDisplayName('🇧🇩Abcd'), '🇧🇩A*cd');
    assert.equal(maskDisplayName('👨‍👩‍👧Abcd'), '👨‍👩‍👧A*cd');
    assert.equal(maskDisplayName('👍🏽Abcd'), '👍🏽A*cd');
    // Unmatched leading combining mark fails closed to empty segments -> '****'
    assert.deepEqual(segmentGraphemes('\u09CDabc'), []);
    assert.equal(maskDisplayName('\u09CDabcde'), '****');
  } finally {
    Object.defineProperty(Intl, 'Segmenter', { value: originalSegmenter, configurable: true, writable: true });
  }
});

test('maskDisplayName fails closed for short or already-masked short inputs and returns empty for blank inputs', () => {
  assert.equal(maskDisplayName(''), '');
  assert.equal(maskDisplayName('   '), '');
  assert.equal(maskDisplayName(null), '');
  assert.equal(maskDisplayName('Abcd'), '****');
  assert.equal(maskDisplayName('Ali'), '****');
  assert.equal(maskDisplayName('A'), '****');
  assert.equal(maskDisplayName('****'), '****');
  assert.equal(maskDisplayName('Sh**ab'), 'Sh**ab');
});

test('maskLookupDisplayName keeps explicit not-provided placeholders readable', () => {
  assert.equal(maskLookupDisplayName('Not provided'), 'Not provided');
  assert.equal(maskLookupDisplayName('দেওয়া হয়নি'), 'দেওয়া হয়নি');
  assert.equal(maskLookupDisplayName('দেওয়া হয়নি'), 'দেওয়া হয়নি');
  assert.equal(maskLookupDisplayName('User 1'), 'Us** 1');
  assert.equal(maskLookupDisplayName('', 'Not provided'), 'Not provided');
});

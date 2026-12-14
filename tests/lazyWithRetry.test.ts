import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPreviewOfflineMode,
  isTransientDynamicImportError,
  retryDynamicImport,
} from '../src/utils/lazyWithRetry';

test('isTransientDynamicImportError identifies dynamic module fetch failures only', () => {
  assert.equal(
    isTransientDynamicImportError(
      new TypeError('Failed to fetch dynamically imported module: https://example.test/src/components/screens/AuthorizationRequestPopup.tsx'),
    ),
    true,
  );
  assert.equal(isTransientDynamicImportError(new Error('Importing a module script failed.')), true);
  assert.equal(isTransientDynamicImportError(new Error('504 Outdated Optimize Dep')), true);
  assert.equal(isTransientDynamicImportError(new SyntaxError('Unexpected token')), false);
  assert.equal(isTransientDynamicImportError(null), false);
});

test('retryDynamicImport recovers after transient dynamic import failures', async () => {
  let calls = 0;
  const delays: number[] = [];
  const result = await retryDynamicImport(
    async () => {
      calls += 1;
      if (calls < 3) {
        throw new TypeError('Failed to fetch dynamically imported module: /src/components/screens/AuthorizationRequestPopup.tsx');
      }
      return { default: 'PopupComponent' };
    },
    {
      retries: 2,
      delaysMs: [150, 400],
      sleep: async ms => {
        delays.push(ms);
      },
    },
  );
  assert.deepEqual(result, { default: 'PopupComponent' });
  assert.equal(calls, 3);
  assert.deepEqual(delays, [150, 400]);
});

test('retryDynamicImport does not retry non-transient errors', async () => {
  let calls = 0;
  await assert.rejects(
    retryDynamicImport(
      async () => {
        calls += 1;
        throw new RangeError('Invalid state');
      },
      { retries: 2, sleep: async () => undefined },
    ),
    /Invalid state/,
  );
  assert.equal(calls, 1);
});

test('retryDynamicImport rethrows after exhausting retries', async () => {
  let calls = 0;
  await assert.rejects(
    retryDynamicImport(
      async () => {
        calls += 1;
        throw new TypeError('Failed to fetch dynamically imported module: /chunk.js');
      },
      { retries: 2, sleep: async () => undefined },
    ),
    /Failed to fetch dynamically imported module/,
  );
  assert.equal(calls, 3);
});

test('retryDynamicImport returns fallback when transient dynamic import errors exhaust retries', async () => {
  let calls = 0;
  const fallback = { default: 'EmptyPopup' };
  const result = await retryDynamicImport(
    async () => {
      calls += 1;
      throw new TypeError('Failed to fetch dynamically imported module: https://example.test/src/components/screens/AuthorizationRequestPopup.tsx');
    },
    { retries: 2, delaysMs: [10, 20], sleep: async () => undefined, fallback },
  );
  assert.equal(result, fallback);
  assert.equal(calls, 3);
});

test('retryDynamicImport still rejects non-transient errors even when fallback is provided', async () => {
  let calls = 0;
  await assert.rejects(
    retryDynamicImport(
      async () => {
        calls += 1;
        throw new SyntaxError('Unexpected token');
      },
      { retries: 2, sleep: async () => undefined, fallback: { default: 'EmptyPopup' } },
    ),
    /Unexpected token/,
  );
  assert.equal(calls, 1);
});

test('isPreviewOfflineMode enables local preview only when disabled or completely unconfigured', () => {
  assert.equal(isPreviewOfflineMode({ supabaseDisabled: 'true' }), true);
  assert.equal(isPreviewOfflineMode({ supabaseDisabled: 'TRUE', supabaseUrl: 'https://x.invalid', supabasePublishableKey: 'k' }), true);
  assert.equal(isPreviewOfflineMode({}), true);
  assert.equal(isPreviewOfflineMode({ supabaseDisabled: 'false', supabaseUrl: '', supabasePublishableKey: '' }), true);
  assert.equal(
    isPreviewOfflineMode({ supabaseDisabled: 'false', supabaseUrl: 'https://x.invalid', supabasePublishableKey: 'anon' }),
    false,
  );
  assert.equal(
    isPreviewOfflineMode({ supabaseUrl: 'https://x.invalid', supabasePublishableKey: '' }),
    false,
  );
});

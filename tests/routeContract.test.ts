import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {test} from 'node:test';
import {
  CANONICAL_HOME_ROUTE,
  OFFICE_MANAGEMENT_ROUTE_ALIASES,
  ROUTES,
  canonicalHomeUrl,
  normalizeRouteLocation,
  publicDemoReceiptId,
  receiptModalCloseRoute,
  receiptReturnRoute,
  resolveHomeShellVariant,
  routeContextFromUrl,
  safePrivateAuthReturnRoute,
  sanitizeHistoryState,
  sanitizeRouteParams,
  standardNavigationRoute,
  validRoute,
  writeRouteContext,
} from '../src/services/routeContract';

test('the TaxPay route contract matches its public and taxpayer app router', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const screens = [...app.matchAll(/case '([a-z_0-9-]+)':/g)].map(match => match[1]);
  assert.deepEqual([...new Set(screens)].sort(), [...ROUTES].sort());
  assert.equal(new Set(ROUTES).size, ROUTES.length);
  assert.equal(CANONICAL_HOME_ROUTE, 'home-2');
  assert.equal((ROUTES as readonly string[]).includes('home-2'), true);
  assert.equal((ROUTES as readonly string[]).includes('landing'), false);
  assert.equal((ROUTES as readonly string[]).includes('home-1'), false);
  assert.equal((ROUTES as readonly string[]).includes('home-3'), false);

  for (const retiredOrInvalid of ['does_not_exist', '', null, undefined, 'landing', 'home-1', 'home-3', 'home-2', 'architecture', 'ontology', 'wizard', 'office_login']) {
    assert.equal(validRoute(retiredOrInvalid), 'home-2', String(retiredOrInvalid));
  }
  assert.equal(validRoute('history'), 'history');
  for (const route of OFFICE_MANAGEMENT_ROUTE_ALIASES) {
    assert.equal((ROUTES as readonly string[]).includes(route), false, route + ' must stay outside TaxPay routes');
    assert.equal(validRoute(route), 'home-2', route);
  }
});

test('standard home navigation and URL normalization resolve all retired/missing/invalid home URLs to canonical home-2', () => {
  for (const route of ['landing', 'home-1', 'home-2', 'home-3', 'does_not_exist', '']) {
    assert.equal(standardNavigationRoute(route), 'home-2');
  }
  for (const route of ['taxpayer_home', 'dashboard', 'history', 'guest', 'guestwh', 'travel', 'taxpayer_login', 'payment_details']) {
    assert.equal(standardNavigationRoute(route), route);
  }

  // Canonical URLs are idempotent (nextUrl === null prevents duplicate history entries or loops).
  assert.deepEqual(normalizeRouteLocation('/nbr-taxpay/', '?action=home-2', ''), {
    route: 'home-2',
    nextUrl: null,
  });
  assert.deepEqual(normalizeRouteLocation('/nbr-taxpay/', '?action=home-2&lang=bn', '#main-content'), {
    route: 'home-2',
    nextUrl: null,
  });
  assert.deepEqual(normalizeRouteLocation('/', '?action=user_guide&lang=bn&category=security', ''), {
    route: 'user_guide',
    nextUrl: null,
  });

  // Root, empty, invalid, legacy home, and Office alias URLs normalize to ?action=home-2 in place.
  const cases: Array<[string, string, string, string]> = [
    ['/', '', '', '/?action=home-2'],
    ['/', '?', '', '/?action=home-2'],
    ['/', '?action=', '', '/?action=home-2'],
    ['/', '?action=invalid', '', '/?action=home-2'],
    ['/', '?action=landing', '', '/?action=home-2'],
    ['/', '?action=home-1', '', '/?action=home-2'],
    ['/', '?action=home-3', '', '/?action=home-2'],
    ['/', '?lang=bn', '', '/?lang=bn&action=home-2'],
    ['/', '?action=home-3&lang=bn', '#top', '/?action=home-2&lang=bn#top'],
    ['/nbr-taxpay/', '?action=officer_home&lang=bn', '', '/nbr-taxpay/?action=home-2&lang=bn'],
    ['/', '?action=home-2&fromHome3=1&fromHome2=1', '', '/?action=home-2'],
  ];
  for (const [pathname, search, hash, expectedUrl] of cases) {
    const result = normalizeRouteLocation(pathname, search, hash);
    assert.equal(result.route, 'home-2', search);
    assert.equal(result.nextUrl, expectedUrl, search);
    // Applying normalizeRouteLocation a second time to the normalized URL must be a no-op (no loop).
    const parsed = new URL(result.nextUrl!, 'https://example.test');
    assert.equal(normalizeRouteLocation(parsed.pathname, parsed.search, parsed.hash).nextUrl, null, 'second pass must be idempotent for ' + search);
  }

  // Legacy route params are stripped safely without losing valid context.
  assert.deepEqual(sanitizeRouteParams({fromHome3: true, fromHome2: true, returnTo: 'history', category: 'security'}), {
    returnTo: 'history',
    category: 'security',
  });

  // Canonical home URL builder preserves deployment base path and language.
  assert.equal(canonicalHomeUrl('/', 'en'), '/?action=home-2');
  assert.equal(canonicalHomeUrl('/', 'bn'), '/?action=home-2&lang=bn');
  assert.equal(canonicalHomeUrl('/nbr-taxpay/', 'en'), '/nbr-taxpay/?action=home-2');
  assert.equal(canonicalHomeUrl('/nbr-taxpay/', 'bn'), '/nbr-taxpay/?action=home-2&lang=bn');

  // History-state sanitization cleans stale taxpayRoute/taxpayParams/taxpaySampleRole even on canonical URLs.
  const poisonedHome = sanitizeHistoryState(
    {taxpayRoute: 'home-3', taxpayParams: {fromHome3: true}, taxpaySampleRole: 'TAXPAYER_INDIVIDUAL', fromHome3: true, customKey: 'keep'},
    'home-2',
    {fromHome3: true}
  );
  assert.equal(poisonedHome.changed, true);
  assert.deepEqual(poisonedHome.state, {customKey: 'keep', taxpayRoute: 'home-2', taxpayParams: {}});

  const alreadyCleanHome = sanitizeHistoryState({taxpayRoute: 'home-2', taxpayParams: {}}, 'home-2', {});
  assert.equal(alreadyCleanHome.changed, false);
  assert.deepEqual(alreadyCleanHome.state, {taxpayRoute: 'home-2', taxpayParams: {}});

  // Valid non-home sample route preserves taxpaySampleRole when not redirected, but drops it on legacy redirect.
  const preservedSample = sanitizeHistoryState(
    {taxpayRoute: 'history', taxpayParams: {}, taxpaySampleRole: 'TAXPAYER_INDIVIDUAL'},
    'history',
    {},
    {dropSampleRole: false}
  );
  assert.equal(preservedSample.changed, false);
  assert.equal(preservedSample.state.taxpaySampleRole, 'TAXPAYER_INDIVIDUAL');

  const droppedOnRedirect = sanitizeHistoryState(
    {taxpayRoute: 'landing', taxpayParams: {fromHome2: true}, taxpaySampleRole: 'TAXPAYER_INDIVIDUAL'},
    'history',
    {},
    {dropSampleRole: true}
  );
  assert.equal(droppedOnRedirect.changed, true);
  assert.equal('taxpaySampleRole' in droppedOnRedirect.state, false);
});

test('published route-to-component index covers every registered screen with an existing file', () => {
  const index = readFileSync('FEATURE_PARITY_v11.md', 'utf8');
  const rows = [...index.matchAll(/^\| ([a-z_0-9-]+) \| (src\/components\/screens\/[A-Za-z0-9]+\.tsx) \|$/gm)];
  assert.deepEqual(rows.map(row => row[1]).sort(), [...ROUTES].sort());
  for (const [, route, filename] of rows) assert.ok(existsSync(filename), route + ': missing ' + filename);
});

test('literal navigation calls never refer to an unregistered screen', () => {
  function scan(dir: string): string[] {
    return readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
      const filename = path.join(dir, entry.name);
      return entry.isDirectory() ? scan(filename) : filename.endsWith('.tsx') ? [filename] : [];
    });
  }
  for (const filename of scan('src/components')) {
    const content = readFileSync(filename, 'utf8');
    for (const match of content.matchAll(/\bnavigate\(\s*['"]([\w-]+)['"]\s*[,)]/g)) {
      assert.ok(ROUTES.some(route => route === match[1]) || OFFICE_MANAGEMENT_ROUTE_ALIASES.some(route => route === match[1]), filename + ': broken navigate(' + match[1] + ')');
    }
  }
  // Named menu arrays use a variable passed to navigate(), so check their route entries too.
  const menuFiles = [
    ...scan('src/components/layout'),
    'src/components/screens/TaxJourney.tsx',
  ];
  for (const filename of menuFiles) {
    const content = readFileSync(filename, 'utf8');
    for (const match of content.matchAll(/\b(?:route|actionKey):\s*['"]([a-z_0-9-]+)['"]/g)) {
      assert.ok(ROUTES.some(route => route === match[1]) || OFFICE_MANAGEMENT_ROUTE_ALIASES.some(route => route === match[1]), filename + ': broken menu destination ' + match[1]);
    }
  }
});

test('navigational context survives deep links, clears across unrelated routes and excludes payment details', () => {
  const search = new URLSearchParams('action=home-2&lang=bn&draftCategory=TAX_WITH_RETURN&initialCategory=SOURCE_TAX_DEPOSIT');
  writeRouteContext('user_guide', {category: 'security', payerTin: '123456789012'}, search);
  assert.equal(search.get('category'), 'security');
  assert.equal(search.has('draftCategory'), false);
  assert.equal(search.has('initialCategory'), false);
  assert.equal(search.has('payerTin'), false);
  assert.equal(search.get('lang'), 'bn');
  assert.deepEqual(routeContextFromUrl('user_guide', search), {category: 'security'});

  writeRouteContext('history', {reviewStatuses: ['FAILED', 'PENDING', 'UNKNOWN']}, search);
  assert.equal(search.get('category'), null);
  assert.equal(search.get('reviewStatuses'), 'FAILED,PENDING');
  assert.deepEqual(routeContextFromUrl('history', search), {reviewStatuses: ['FAILED', 'PENDING']});
  writeRouteContext('home-2', {category: 'security'}, search);
  assert.equal(search.has('reviewStatuses'), false);
  assert.deepEqual(routeContextFromUrl('home-2', search), {});
});

test('receipt origin remains a safe, reloadable list route and cannot become an arbitrary redirect', () => {
  const search = new URLSearchParams('action=payment_details&returnTo=https://unsafe.example');
  assert.equal(receiptReturnRoute('payment_search'), 'history');
  assert.equal(receiptReturnRoute('taxpayer_360'), 'history');
  assert.equal(receiptReturnRoute('dashboard'), 'dashboard');
  assert.equal(receiptReturnRoute('landing'), 'history');
  assert.equal(receiptReturnRoute('https://unsafe.example'), 'history');
  assert.deepEqual(routeContextFromUrl('payment_details', search), {returnTo: 'history'});
  writeRouteContext('payment_details', {returnTo: 'payment_search', payerTin: '123456789012'}, search);
  assert.equal(search.get('returnTo'), 'history');
  assert.equal(search.has('payerTin'), false);
  assert.deepEqual(routeContextFromUrl('payment_details', search), {returnTo: 'history'});
  writeRouteContext('user_guide', {category: 'travel'}, search);
  assert.equal(search.has('returnTo'), false);

  // Direct public confirmed receipt without explicit returnTo must NOT synthesize returnTo=history.
  const directTxId = 'fd718297-1e32-421c-a951-987f4e92a991';
  const directSearch = new URLSearchParams(`action=payment_details&transactionId=${directTxId}`);
  assert.deepEqual(routeContextFromUrl('payment_details', directSearch), {transactionId: directTxId});
  const writeDirect = new URLSearchParams('action=payment_details');
  writeRouteContext('payment_details', {transactionId: directTxId}, writeDirect);
  assert.equal(writeDirect.has('returnTo'), false);
  assert.equal(writeDirect.get('transactionId'), directTxId);

  // Modal close route: guest always closes to canonical home-2; signed-in user returns to allowed private origin.
  assert.equal(receiptModalCloseRoute(undefined, false), 'home-2');
  assert.equal(receiptModalCloseRoute('history', false), 'home-2');
  assert.equal(receiptModalCloseRoute('https://unsafe.example', false), 'home-2');
  assert.equal(receiptModalCloseRoute(undefined, true), 'history');
  assert.equal(receiptModalCloseRoute('history', true), 'history');
  assert.equal(receiptModalCloseRoute('dashboard', true), 'dashboard');
  assert.equal(receiptModalCloseRoute('taxpayer_home', true), 'taxpayer_home');
  assert.equal(receiptModalCloseRoute('https://unsafe.example', true), 'history');
});

test('public synthetic receipt deep links restore only known fixtures and never private record identifiers', () => {
  assert.equal(publicDemoReceiptId('rcpt-101'), 'rcpt-101');
  assert.equal(publicDemoReceiptId('rcpt-104'), 'rcpt-104');
  assert.equal(publicDemoReceiptId('rcpt-105'), null);
  assert.equal(publicDemoReceiptId('rcpt-private-123'), null);
  const search = new URLSearchParams('action=payment_details&lang=bn');
  writeRouteContext('payment_details', {
    returnTo: 'taxpayer_360', receiptId: 'private-record-42', demoReceipt: 'rcpt-101', payerTin: '123456789012'
  }, search);
  assert.equal(search.toString(), 'action=payment_details&lang=bn&returnTo=history&demoReceipt=rcpt-101');
  assert.deepEqual(routeContextFromUrl('payment_details', search), {returnTo: 'history', demoReceipt: 'rcpt-101'});
  search.set('demoReceipt', 'private-record-42');
  assert.deepEqual(routeContextFromUrl('payment_details', search), {returnTo: 'history'});
  writeRouteContext('history', {}, search);
  assert.equal(search.has('demoReceipt'), false);
});

test('Beneficiaries is a safe return destination after verified account sign-in', () => {
  const query = new URLSearchParams('action=secure_workspace&lang=bn');
  writeRouteContext('secure_workspace', {returnTo: 'beneficiaries'}, query);
  assert.equal(query.get('returnTo'), 'beneficiaries');
  assert.equal(query.get('lang'), 'bn');
  assert.deepEqual(routeContextFromUrl('secure_workspace', query), {returnTo: 'beneficiaries'});
  writeRouteContext('secure_workspace', {returnTo: 'https://evil.example', payerTin: '123456789012'}, query);
  assert.equal(query.has('returnTo'), false);
  assert.equal(query.has('payerTin'), false);
  query.set('returnTo', '../../unsafe');
  assert.deepEqual(routeContextFromUrl('secure_workspace', query), {});
  writeRouteContext('secure_workspace', {returnTo: 'account_profile'}, query);
  assert.equal(query.get('returnTo'), 'account_profile');
  assert.deepEqual(routeContextFromUrl('secure_workspace', query), {returnTo: 'account_profile'});
  assert.equal(safePrivateAuthReturnRoute('manage_authorization'), 'manage_authorization');
  for (const blocked of [null, undefined, '', 'payment_details', 'office_login', 'https://evil.example', '../../escape'])
    assert.equal(safePrivateAuthReturnRoute(blocked), null);
  writeRouteContext('home-2', {}, query);
  assert.equal(query.has('returnTo'), false);
});

test('dashboard month chart links keep exact safe calendar month through reload but never leak to other routes', () => {
  const url = new URLSearchParams('action=history&lang=bn');
  writeRouteContext('history', {categoryFilter: 'income', monthFilter: '2026-06', payerTin: '012345678901'}, url);
  assert.equal(url.get('monthFilter'), '2026-06');
  assert.equal(url.has('payerTin'), false);
  assert.deepEqual(routeContextFromUrl('history', url), {categoryFilter: 'income', monthFilter: '2026-06'});
  writeRouteContext('history', {categoryFilter: 'travel', monthFilter: '2026-13'}, url);
  assert.equal(url.has('monthFilter'), false);
  url.set('monthFilter', '2026-00');
  assert.deepEqual(routeContextFromUrl('history', url), {categoryFilter: 'travel'});
  writeRouteContext('journey', {}, url);
  assert.equal(url.has('monthFilter'), false);
});

test('received activity is a reloadable private history view and clears on navigation', () => {
  const url = new URLSearchParams('action=history&lang=bn');
  writeRouteContext('history', {activityView: 'received', recipientTin: '123456789012'}, url);
  assert.equal(url.get('activityView'), 'received');
  assert.equal(url.has('recipientTin'), false);
  assert.deepEqual(routeContextFromUrl('history', url), {activityView: 'received'});
  assert.deepEqual(routeContextFromUrl('dashboard', url), {});
  writeRouteContext('history', {}, url);
  assert.equal(url.has('activityView'), false);
  url.set('activityView', 'unknown');
  assert.deepEqual(routeContextFromUrl('history', url), {});
  writeRouteContext('notifications', {activityView: 'received'}, url);
  assert.equal(url.has('activityView'), false);
});

test('Home 2 is the sole homepage shell variant across overlays and legacy routes', () => {
  assert.equal(resolveHomeShellVariant({currentRoute: 'home-2'}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'landing'}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'home-1'}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'home-3'}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'taxpayer_login', loginOverlay: true}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'office_login'}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'architecture'}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'ontology'}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'wizard'}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'verify', receiptOverlayRoute: true}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'payment_details', receiptOverlayRoute: true}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'history', privateSampleGate: true}), 'home-2');
  assert.equal(resolveHomeShellVariant({currentRoute: 'does_not_exist'}), 'home-2');

  for (const route of ['taxpayer_home', 'history', 'guest', 'guestwh', 'travel', 'user_guide', 'account_profile']) {
    assert.equal(resolveHomeShellVariant({currentRoute: route}), 'none', route);
  }
});

test('permanent Group 03 single-homepage lock: Home1 and Home3 implementations and assets are completely removed', () => {
  assert.equal(existsSync('src/components/screens/home3'), false, 'Home3 directory must be deleted');
  assert.equal(existsSync('src/components/screens/home3/Home3Layout.tsx'), false);
  assert.equal(existsSync('src/components/screens/home3/home3.css'), false);
  assert.equal(existsSync('src/components/screens/home3/assets/parliament.jpg'), false);
  assert.equal(existsSync('src/components/screens/home3/assets/nbr-logo.png'), false);
  assert.equal(existsSync('src/styles/taxpay-hero-carousel.css'), false, 'Retired Home1 carousel stylesheet must be deleted');

  const publicLanding = readFileSync('src/components/screens/PublicLanding.tsx', 'utf8');
  assert.doesNotMatch(publicLanding, /citizen-public-hub|PublicHomeHeader|defaultHome|home1|Home3Layout|home3|fromHome3/i);
  assert.match(publicLanding, /<Home2Layout\b/);

  const app = readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(app, /case\s+'(?:landing|home-1|home-3)'|home3Shell|home3-import-shell|fromHome3/);
  assert.match(app, /currentRoute\s*===\s*'verify'\s*\?\s*<PublicServiceModal[^>]*onClose=\{\(\)\s*=>\s*navigate\('home-2'\)\}/);
  assert.match(app, /onClose=\{\(\)\s*=>\s*navigate\(receiptModalCloseRoute\(routeParams\.returnTo,\s*taxpayerSession\)\)\}/);
  assert.match(app, /loginOverlay[\s\S]*<TaxpayerLoginDialog[^>]*onClose=\{\(\)\s*=>\s*navigate\('home-2'\)\}/);

  const receiptLookup = readFileSync('src/components/screens/ReceiptLookup.tsx', 'utf8');
  assert.match(receiptLookup, /if\s*\(embedded\)\s*navigate\('home-2'\)/);
  assert.doesNotMatch(receiptLookup, /fromHome3|home-3/);

  function scanSource(dir: string): string[] {
    return readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
      const filename = path.join(dir, entry.name);
      return entry.isDirectory() ? scanSource(filename) : /\.(?:ts|tsx|css)$/.test(filename) ? [filename] : [];
    });
  }
  const forbiddenPatterns = [
    /Home3Layout/,
    /home3\.css/,
    /home3-root/,
    /home3-import-shell/,
    /['"]home-3['"]/,
    /public-home-sections/,
    /public-benefits__/,
    /public-record-discovery/,
    /taxpay-hero-carousel\.css/,
    /parliament\.jpg/,
  ];
  for (const filename of scanSource('src')) {
    const content = readFileSync(filename, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(content, pattern, `${filename} must not reintroduce retired Home1/Home3 token ${pattern}`);
    }
  }
});

test('EN and BN Log in and Log out labels stay aligned across public headers, navigation, account center, and login dialog', () => {
  const publicHeader = readFileSync('src/components/layout/PublicHomeHeader.tsx', 'utf8');
  assert.match(publicHeader, /bn\s*\?\s*'লগইন'\s*:\s*'Log in'/);
  assert.match(publicHeader, /bn\s*\?\s*'লগআউট'\s*:\s*'Log out'/);

  const citizenNav = readFileSync('src/components/layout/CitizenNavigation.tsx', 'utf8');
  assert.match(citizenNav, /bn\s*\?\s*'লগইন'\s*:\s*'Log in'/);
  assert.match(citizenNav, /bn\s*\?\s*'লগআউট'\s*:\s*'Log out'/);

  const home2I18n = readFileSync('src/components/screens/home2/i18n.ts', 'utf8');
  assert.match(home2I18n, /login:\s*'Log in'/);
  assert.match(home2I18n, /login:\s*'লগইন'/);

  const loginDialog = readFileSync('src/components/screens/TaxpayerLoginDialog.tsx', 'utf8');
  assert.match(loginDialog, /'Login to your sohojkor account'/);

  const accountCenter = readFileSync('src/components/screens/AccountCenter.tsx', 'utf8');
  assert.match(accountCenter, /logout:\s*'Log out'/);
  assert.match(accountCenter, /logout:\s*'লগআউট'/);
});

test('standalone TravelTax and PaymentDetailView pass truthful destination back labels to ReceiptView', () => {
  const receiptView = readFileSync('src/components/common/ReceiptView.tsx', 'utf8');
  assert.match(receiptView, /const resolvedBackLabel = backLabel \?\? \(bn \? 'পেমেন্ট নিশ্চিতকরণে ফিরুন' : 'Back to confirmation'\);/);
  assert.match(receiptView, /backLabel=\{backLabel\}/);

  const travelTax = readFileSync('src/components/screens/TravelTax.tsx', 'utf8');
  assert.match(travelTax, /onBack=\{\(\)\s*=>\s*navigate\('home-2'\)\}\s*\n\s*backLabel=\{tr\('Back to home', 'মূল পাতায় ফিরুন'\)\}/);

  const paymentDetailView = readFileSync('src/components/screens/PaymentDetailView.tsx', 'utf8');
  assert.match(paymentDetailView, /<ReceiptView receipt=\{receipt\} embedded=\{embedded\} certificate onBack=\{onClose\} backLabel=\{backLabel\}\/>/);
  assert.match(paymentDetailView, /<ReceiptView receipt=\{availableReceipt\} embedded=\{embedded\} onBack=\{closeView\} backLabel=\{backLabel\} \/>/);
});


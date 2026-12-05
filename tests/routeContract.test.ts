import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {test} from 'node:test';
import {OFFICE_MANAGEMENT_ROUTE_ALIASES, ROUTES, publicDemoReceiptId, receiptReturnRoute, resolveHomeShellVariant, routeContextFromUrl, safePrivateAuthReturnRoute, standardNavigationRoute, validRoute, writeRouteContext} from '../src/services/routeContract';

test('the TaxPay route contract matches its public and taxpayer app router', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const screens = [...app.matchAll(/case '([a-z_0-9-]+)':/g)].map(match => match[1]);
  screens.push('office_login');
  assert.deepEqual([...new Set(screens)].sort(), [...ROUTES].sort());
  assert.equal(new Set(ROUTES).size, ROUTES.length);
  assert.equal(validRoute('does_not_exist'), 'home-2');
  assert.equal(validRoute(''), 'home-2');
  assert.equal(validRoute(null), 'home-2');
  assert.equal(validRoute(undefined), 'home-2');
  assert.equal(validRoute('landing'), 'landing');
  assert.equal(validRoute('history'), 'history');
  assert.equal(validRoute('home-2'), 'home-2');
  assert.equal(validRoute('home-3'), 'home-3');
  for (const route of OFFICE_MANAGEMENT_ROUTE_ALIASES) {
    assert.equal((ROUTES as readonly string[]).includes(route), false, route + ' must stay outside TaxPay routes');
    assert.equal(validRoute(route), 'home-2', route);
  }
});

test('standard home navigation resolves legacy destinations without changing contextual or private routes', () => {
  for(const route of ['landing','home-2','does_not_exist','']) assert.equal(standardNavigationRoute(route),'home-2');
  for(const route of ['taxpayer_home','dashboard','history','guest','guestwh','travel','home-3','taxpayer_login','payment_details']) assert.equal(standardNavigationRoute(route),route);
  assert.equal(validRoute('landing'),'landing'); // deliberate historical review URL only
});

test('published route-to-component index covers every registered screen with an existing file', () => {
  const index = readFileSync('FEATURE_PARITY_v11.md', 'utf8');
  const rows = [...index.matchAll(/^\| ([a-z_0-9-]+) \| (src\/components\/screens\/[A-Za-z0-9]+\.tsx) \|$/gm)];
  assert.deepEqual(rows.map(row=>row[1]).sort(), [...ROUTES].sort());
  for (const [,route,filename] of rows) assert.ok(existsSync(filename),route+': missing '+filename);
});

test('literal navigation calls never refer to an unregistered screen', () => {
  function scan(dir: string): string[] {
    return readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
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
    'src/components/screens/ParityRegisterModal.tsx',
    'src/components/screens/OfficerHome.tsx'
  ];
  for (const filename of menuFiles) {
    const content = readFileSync(filename, 'utf8');
    for (const match of content.matchAll(/\b(?:route|actionKey):\s*['"]([a-z_0-9-]+)['"]/g)) {
      assert.ok(ROUTES.some(route => route === match[1]) || OFFICE_MANAGEMENT_ROUTE_ALIASES.some(route => route === match[1]), filename + ': broken menu destination ' + match[1]);
    }
  }
});

test('navigational context survives deep links, clears across unrelated routes and excludes payment details', () => {
  const search = new URLSearchParams('action=landing&lang=bn&draftCategory=TAX_WITH_RETURN&initialCategory=SOURCE_TAX_DEPOSIT');
  writeRouteContext('user_guide', {category:'security', payerTin:'123456789012'}, search);
  assert.equal(search.get('category'), 'security');
  assert.equal(search.has('draftCategory'), false);
  assert.equal(search.has('initialCategory'), false);
  assert.equal(search.has('payerTin'), false);
  assert.equal(search.get('lang'), 'bn');
  assert.deepEqual(routeContextFromUrl('user_guide', search), {category:'security'});

  writeRouteContext('history', {reviewStatuses:['FAILED','PENDING','UNKNOWN']}, search);
  assert.equal(search.get('category'), null);
  assert.equal(search.get('reviewStatuses'), 'FAILED,PENDING');
  assert.deepEqual(routeContextFromUrl('history', search), {reviewStatuses:['FAILED','PENDING']});
  writeRouteContext('landing', {category:'security'}, search);
  assert.equal(search.has('reviewStatuses'), false);
  assert.deepEqual(routeContextFromUrl('landing', search), {});
});

test('receipt origin remains a safe, reloadable list route and cannot become an arbitrary redirect', () => {
  const search = new URLSearchParams('action=payment_details&returnTo=https://unsafe.example');
  assert.equal(receiptReturnRoute('payment_search'), 'history');
  assert.equal(receiptReturnRoute('taxpayer_360'), 'history');
  assert.equal(receiptReturnRoute('dashboard'), 'dashboard');
  assert.equal(receiptReturnRoute('landing'), 'history');
  assert.equal(receiptReturnRoute('https://unsafe.example'), 'history');
  assert.deepEqual(routeContextFromUrl('payment_details', search), {returnTo:'history'});
  writeRouteContext('payment_details', {returnTo:'payment_search',payerTin:'123456789012'}, search);
  assert.equal(search.get('returnTo'), 'history');
  assert.equal(search.has('payerTin'), false);
  assert.deepEqual(routeContextFromUrl('payment_details',search), {returnTo:'history'});
  writeRouteContext('user_guide', {category:'travel'}, search);
  assert.equal(search.has('returnTo'), false);
});

test('public synthetic receipt deep links restore only known fixtures and never private record identifiers', () => {
  assert.equal(publicDemoReceiptId('rcpt-101'), 'rcpt-101');
  assert.equal(publicDemoReceiptId('rcpt-104'), 'rcpt-104');
  assert.equal(publicDemoReceiptId('rcpt-105'), null);
  assert.equal(publicDemoReceiptId('rcpt-private-123'), null);
  const search = new URLSearchParams('action=payment_details&lang=bn');
  writeRouteContext('payment_details', {
    returnTo:'taxpayer_360',receiptId:'private-record-42',demoReceipt:'rcpt-101',payerTin:'123456789012'
  },search);
  assert.equal(search.toString(),'action=payment_details&lang=bn&returnTo=history&demoReceipt=rcpt-101');
  assert.deepEqual(routeContextFromUrl('payment_details',search),{returnTo:'history',demoReceipt:'rcpt-101'});
  search.set('demoReceipt','private-record-42');
  assert.deepEqual(routeContextFromUrl('payment_details',search),{returnTo:'history'});
  writeRouteContext('history',{},search);
  assert.equal(search.has('demoReceipt'),false);
});

test('Beneficiaries is a safe return destination after verified account sign-in',()=>{
  const query=new URLSearchParams('action=secure_workspace&lang=bn');
  writeRouteContext('secure_workspace',{returnTo:'beneficiaries'},query);
  assert.equal(query.get('returnTo'),'beneficiaries');
  assert.equal(query.get('lang'),'bn');
  assert.deepEqual(routeContextFromUrl('secure_workspace',query),{returnTo:'beneficiaries'});
  writeRouteContext('secure_workspace',{returnTo:'https://evil.example',payerTin:'123456789012'},query);
  assert.equal(query.has('returnTo'),false);
  assert.equal(query.has('payerTin'),false);
  query.set('returnTo','../../unsafe');
  assert.deepEqual(routeContextFromUrl('secure_workspace',query),{});
  writeRouteContext('secure_workspace',{returnTo:'account_profile'},query);
  assert.equal(query.get('returnTo'),'account_profile');
  assert.deepEqual(routeContextFromUrl('secure_workspace',query),{returnTo:'account_profile'});
  assert.equal(safePrivateAuthReturnRoute('manage_authorization'),'manage_authorization');
  for(const blocked of [null,undefined,'','payment_details','office_login','https://evil.example','../../escape'])
    assert.equal(safePrivateAuthReturnRoute(blocked),null);
  writeRouteContext('landing',{},query);
  assert.equal(query.has('returnTo'),false);
});

test('dashboard month chart links keep exact safe calendar month through reload but never leak to other routes',()=>{
  const url=new URLSearchParams('action=history&lang=bn');
  writeRouteContext('history',{categoryFilter:'income',monthFilter:'2026-06',payerTin:'012345678901'},url);
  assert.equal(url.get('monthFilter'),'2026-06');
  assert.equal(url.has('payerTin'),false);
  assert.deepEqual(routeContextFromUrl('history',url),{categoryFilter:'income',monthFilter:'2026-06'});
  writeRouteContext('history',{categoryFilter:'travel',monthFilter:'2026-13'},url);
  assert.equal(url.has('monthFilter'),false);
  url.set('monthFilter','2026-00');
  assert.deepEqual(routeContextFromUrl('history',url),{categoryFilter:'travel'});
  writeRouteContext('journey',{},url);
  assert.equal(url.has('monthFilter'),false);
});


test('received activity is a reloadable private history view and clears on navigation',()=>{
  const url=new URLSearchParams('action=history&lang=bn');
  writeRouteContext('history',{activityView:'received',recipientTin:'123456789012'},url);
  assert.equal(url.get('activityView'),'received');
  assert.equal(url.has('recipientTin'),false);
  assert.deepEqual(routeContextFromUrl('history',url),{activityView:'received'});
  assert.deepEqual(routeContextFromUrl('dashboard',url),{});
  writeRouteContext('history',{},url);
  assert.equal(url.has('activityView'),false);
  url.set('activityView','unknown');
  assert.deepEqual(routeContextFromUrl('history',url),{});
  writeRouteContext('notifications',{activityView:'received'},url);
  assert.equal(url.has('activityView'),false);
});

test('Home 2 and Home 3 shell variants are strictly mutually exclusive across origins and overlays', () => {
  assert.equal(resolveHomeShellVariant({ currentRoute: 'landing' }), 'home-2');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'home-2' }), 'home-2');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'taxpayer_login', loginOverlay: true }), 'home-2');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'office_login', loginOverlay: true }), 'home-2');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'verify', receiptOverlayRoute: true }), 'home-2');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'payment_details', receiptOverlayRoute: true }), 'home-2');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'history', privateSampleGate: true }), 'home-2');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'does_not_exist' }), 'home-2');

  assert.equal(resolveHomeShellVariant({ currentRoute: 'home-3' }), 'home-3');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'landing', fromHome3: true }), 'home-3');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'taxpayer_login', fromHome3: true, loginOverlay: true }), 'home-3');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'office_login', fromHome3: true, loginOverlay: true }), 'home-3');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'verify', fromHome3: true, receiptOverlayRoute: true }), 'home-3');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'payment_details', fromHome3: true, receiptOverlayRoute: true }), 'home-3');
  assert.equal(resolveHomeShellVariant({ currentRoute: 'history', fromHome3: true, privateSampleGate: true }), 'home-3');

  for (const route of ['taxpayer_home', 'history', 'guest', 'guestwh', 'travel', 'user_guide', 'account_profile']) {
    assert.equal(resolveHomeShellVariant({ currentRoute: route }), 'none', route);
    assert.equal(resolveHomeShellVariant({ currentRoute: route, fromHome3: true }), 'none', route + ' fromHome3');
  }
});

test('PublicLanding and public overlay close targets preserve mutual exclusivity without Home 1 fallback', () => {
  const publicLanding = readFileSync('src/components/screens/PublicLanding.tsx', 'utf8');
  assert.doesNotMatch(publicLanding, /citizen-public-hub|PublicHomeHeader|defaultHome|home1/i);
  assert.match(publicLanding, /if\s*\(home3\)\s*return\s*<>.*<Home3Layout\b/s);
  assert.match(publicLanding, /<Home2Layout\b/);

  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(
    app,
    /currentRoute\s*===\s*'verify'\s*\?\s*<PublicServiceModal[^>]*onClose=\{\(\)\s*=>\s*navigate\(routeParams\.fromHome3\s*===\s*true\s*\?\s*'home-3'\s*:\s*'home-2'\)\}/,
  );
  assert.match(
    app,
    /onClose=\{\(\)\s*=>\s*navigate\(routeParams\.returnTo\s*\|\|\s*taxpayerSession\s*\?\s*receiptReturnRoute\(routeParams\.returnTo\)\s*:\s*\(routeParams\.fromHome3\s*===\s*true\s*\?\s*'home-3'\s*:\s*'home-2'\)\)\}/,
  );
  assert.match(
    app,
    /loginOverlay[\s\S]*<TaxpayerLoginDialog[^>]*onClose=\{\(\)\s*=>\s*navigate\(routeParams\.fromHome3\s*===\s*true\s*\?\s*'home-3'\s*:\s*'home-2'\)\}/,
  );

  const receiptLookup = readFileSync('src/components/screens/ReceiptLookup.tsx', 'utf8');
  assert.match(receiptLookup, /if\s*\(embedded\)\s*navigate\(routeParams\.fromHome3\s*===\s*true\s*\?\s*'home-3'\s*:\s*'home-2'\)/);
});

test('EN and BN Login and Logout labels stay aligned across public headers, navigation, account center, and login dialog', () => {
  const publicHeader = readFileSync('src/components/layout/PublicHomeHeader.tsx', 'utf8');
  assert.match(publicHeader, /bn\s*\?\s*'লগইন'\s*:\s*'Login'/);
  assert.match(publicHeader, /bn\s*\?\s*'লগআউট'\s*:\s*'Logout'/);

  const citizenNav = readFileSync('src/components/layout/CitizenNavigation.tsx', 'utf8');
  assert.match(citizenNav, /bn\s*\?\s*'লগইন'\s*:\s*'Login'/);
  assert.match(citizenNav, /bn\s*\?\s*'লগআউট'\s*:\s*'Logout'/);

  const home2I18n = readFileSync('src/components/screens/home2/i18n.ts', 'utf8');
  assert.match(home2I18n, /login:\s*'Login'/);
  assert.match(home2I18n, /login:\s*'লগইন'/);

  const home3 = readFileSync('src/components/screens/home3/Home3Layout.tsx', 'utf8');
  assert.match(home3, /t\("Login",\s*"লগইন"\)/);

  const loginDialog = readFileSync('src/components/screens/TaxpayerLoginDialog.tsx', 'utf8');
  assert.match(loginDialog, /'Login to your sohojkor account'/);

  const accountCenter = readFileSync('src/components/screens/AccountCenter.tsx', 'utf8');
  assert.match(accountCenter, /logout:\s*'Logout'/);
  assert.match(accountCenter, /logout:\s*'লগআউট'/);
});


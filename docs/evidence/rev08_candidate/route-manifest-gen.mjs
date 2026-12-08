#!/usr/bin/env node
/**
 * Generates Baseline A / Candidate C Route, Alias, Entry, Query & Return Manifest.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const ROUTES = [
  'home-2', 'user_guide', 'secure_workspace', 'head_catalogue', 'guest', 'guestwh',
  'travel', 'verify', 'incident', 'architecture', 'taxpayer_home', 'dashboard',
  'wizard', 'history', 'payment_details', 'ledger', 'journey', 'certificates',
  'corrections', 'notifications', 'payment_notifications', 'account_notifications',
  'account_profile', 'account_settings', 'manage_authorization', 'beneficiaries',
  'services', 'taxpayer_login', 'office_login', 'ontology', 'glossary', 'guidance',
];

const OFFICE_ALIASES = [
  'officer_home', 'taxpayer_360', 'payment_search', 'correction_queue', 'case_management',
  'incident_investigation', 'offline_evidence', 'audit_trail', 'intelligence', 'monitoring',
];

function findTriggers(route) {
  const hits = [];
  const srcFiles = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = path.relative(ROOT, full).split(path.sep).join('/');
      if (ent.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(ent.name)) srcFiles.push(rel);
    }
  }
  walk(path.join(ROOT, 'src'));
  const patterns = [
    new RegExp(`navigate\\(['"\`]${route}['"\`]`),
    new RegExp(`route\\s*:\\s*['"\`]${route}['"\`]`),
    new RegExp(`case\\s+['"\`]${route}['"\`]`),
    new RegExp(`\\?action=${route}\\b`),
  ];
  for (const rel of srcFiles) {
    const lines = read(rel).split('\n');
    lines.forEach((line, i) => {
      if (patterns.some((p) => p.test(line))) {
        hits.push({ file: rel, line: i + 1, snippet: line.trim().slice(0, 140) });
      }
    });
  }
  return hits;
}

const routeMeta = {
  'home-2': { category: 'public', component: 'PublicLanding (home2Shell)', queryParams: ['lang'], disposition: 'RETAIN_CANONICAL' },
  user_guide: { category: 'public', component: 'PublicUserGuide', queryParams: ['category', 'lang'], disposition: 'RETAIN_ACTIVE' },
  guidance: { category: 'alias_public', component: 'PublicUserGuide (alias of user_guide)', queryParams: ['category', 'lang'], disposition: 'RETAIN_COMPAT_ALIAS' },
  secure_workspace: { category: 'protected_contextual', component: 'SecureWorkspace', queryParams: ['draftCategory', 'returnTo', 'lang'], disposition: 'RETAIN_REQUIRED' },
  head_catalogue: { category: 'public_catalogue', component: 'HeadCatalogue', queryParams: ['lang'], disposition: 'RETAIN_REQUIRED' },
  guest: { category: 'payment_flow', component: 'GuestPayment (withholding=false)', queryParams: ['initialCategory', 'lang'], disposition: 'RETAIN_REQUIRED_CNP04' },
  guestwh: { category: 'payment_flow', component: 'GuestPayment (withholding=true)', queryParams: ['lang'], disposition: 'RETAIN_REQUIRED_CNP04' },
  travel: { category: 'payment_flow', component: 'TravelTax', queryParams: ['lang'], disposition: 'RETAIN_REQUIRED_CNP04' },
  verify: { category: 'public_receipt_overlay', component: 'PublicServiceModal(status) over PublicLanding', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  incident: { category: 'public', component: 'PublicReport', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  architecture: { category: 'dev_diagnostic', component: 'ArchitectureView', queryParams: ['lang'], disposition: 'RETAIN_COMPAT_CNP02' },
  taxpayer_home: { category: 'private_workspace', component: 'User1DemoExperience | TaxpayerDashboard', queryParams: ['demoUser', 'lang'], disposition: 'RETAIN_CANONICAL_OVERVIEW' },
  dashboard: { category: 'alias_private', component: 'User1DemoExperience | TaxpayerDashboard (alias of taxpayer_home)', queryParams: ['lang'], disposition: 'RETAIN_COMPAT_ALIAS' },
  wizard: { category: 'private_payment_wrapper', component: 'PaymentWizard', queryParams: ['initialCategory', 'lang'], disposition: 'RETAIN_REQUIRED_CNP04' },
  history: { category: 'private_workspace', component: 'PaymentHistory | User1DemoExperience', queryParams: ['activityView=received', 'trackPayment=1', 'categoryFilter', 'monthFilter', 'reviewStatuses', 'lang'], disposition: 'RETAIN_CANONICAL_ACTIVITY' },
  payment_details: { category: 'public_or_private_receipt_overlay', component: 'TaxPayModal + PaymentDetailView over PublicLanding', queryParams: ['demoReceipt', 'transactionId', 'docAction', 'returnTo', 'lang'], disposition: 'RETAIN_REQUIRED' },
  ledger: { category: 'private_workspace', component: 'TaxLedger | User1DemoExperience', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  journey: { category: 'private_workspace', component: 'TaxJourney | User1DemoExperience', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  certificates: { category: 'private_workspace', component: 'CertificatesView | User1DemoExperience', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE_DUAL_REVIEW_CONTEXT' },
  corrections: { category: 'private_workspace', component: 'CorrectionInquiries | CorrectionRequests | PreviewReceivedPaymentReport | User1DemoExperience', queryParams: ['correctionYear', 'lang'], disposition: 'RETAIN_ACTIVE' },
  notifications: { category: 'private_legacy_session', component: 'NotificationsView', queryParams: ['lang'], disposition: 'RETAIN_COMPAT_CNP05' },
  payment_notifications: { category: 'session_vs_account_inbox', component: 'AccountCenter(notifications) | NotificationsView', queryParams: ['lang'], disposition: 'RETAIN_REQUIRED_CNP05' },
  account_notifications: { category: 'private_workspace', component: 'AccountCenter(notifications) | NotificationsView | User1DemoExperience', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  account_profile: { category: 'private_workspace', component: 'UnifiedTaxpayerProfilePage | AccountCenter(profile) | User1DemoExperience', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  account_settings: { category: 'private_workspace', component: 'AccountCenter(settings) | User1DemoExperience', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  manage_authorization: { category: 'private_contextual_only', component: 'ManageAuthorization', queryParams: ['lang'], disposition: 'RETAIN_ROUTE_HIDE_OPTIONAL_MENU_SHORTCUT_ONLY' },
  beneficiaries: { category: 'private_workspace', component: 'Beneficiaries | User1DemoExperience', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  services: { category: 'private_workspace', component: 'PaymentServicesPage | User1DemoExperience', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
  taxpayer_login: { category: 'auth_overlay', component: 'TaxpayerLoginDialog over PublicLanding', queryParams: ['lang'], disposition: 'RETAIN_CANONICAL_LOGIN' },
  office_login: { category: 'alias_auth_overlay', component: 'TaxpayerLoginDialog over PublicLanding (compat alias)', queryParams: ['lang'], disposition: 'RETAIN_COMPAT_ALIAS' },
  ontology: { category: 'dev_diagnostic', component: 'OntologyView', queryParams: ['lang'], disposition: 'RETAIN_COMPAT_CNP02' },
  glossary: { category: 'public_knowledge', component: 'GlossaryView', queryParams: ['lang'], disposition: 'RETAIN_ACTIVE' },
};

const isPrivateAccountSet = new Set([
  'taxpayer_home', 'dashboard', 'wizard', 'history', 'ledger', 'journey',
  'certificates', 'corrections', 'notifications', 'account_notifications',
  'account_profile', 'account_settings', 'manage_authorization', 'beneficiaries', 'services',
]);

const registeredRecords = ROUTES.map((r) => {
  const meta = routeMeta[r] || {};
  const triggers = findTriggers(r);
  return {
    action: r,
    urlPattern: `?action=${r}`,
    category: meta.category,
    component: meta.component,
    privateRouteGated: isPrivateAccountSet.has(r) || r === 'payment_details',
    queryParams: meta.queryParams || [],
    disposition: meta.disposition,
    triggerCount: triggers.length,
    triggers,
  };
});

const officeAliasRecords = OFFICE_ALIASES.map((a) => ({
  alias: a,
  resolvedRoute: 'home-2',
  mechanism: 'routeContract.ts validRoute -> officeManagementAliases resolves to CANONICAL_HOME_ROUTE',
  disposition: 'RETAIN_SAFE_HOME2_FALLBACK',
}));

const publicPreviewRecords = [
  {
    path: 'public/taxpayer-dashboard-preview.html',
    dependency: '.github/workflows/pages.yml:1076 PREVIEW_URL release check',
    disposition: 'RETAIN_REQUIRED_WORK_OWNED',
  },
  {
    path: 'public/travel-tax-ui-preview.html',
    dependency: 'tests/e2e/travel-tax-2026-journeys.spec.ts:1216,1246',
    disposition: 'RETAIN_REQUIRED_WORK_OWNED',
  },
];

const outJson = {
  generatedAt: new Date().toISOString(),
  registeredRoutesCount: registeredRecords.length,
  retiredOfficeAliasesCount: officeAliasRecords.length,
  publicPreviewHtmlCount: publicPreviewRecords.length,
  registeredRoutes: registeredRecords,
  retiredOfficeAliases: officeAliasRecords,
  publicHtmlPreviews: publicPreviewRecords,
};

const outDir = path.join(ROOT, 'docs/evidence/rev08_candidate');
const label = process.argv[2] || 'baseline-a';
fs.writeFileSync(path.join(outDir, `route-entry-return-manifest-${label}.json`), JSON.stringify(outJson, null, 2) + '\n', 'utf8');

const csvRows = [
  'type,id,url_pattern,category,private_gated,component,query_params,disposition,trigger_count',
  ...registeredRecords.map((r) =>
    ['route', r.action, r.urlPattern, r.category, String(r.privateRouteGated), `"${r.component}"`, `"${r.queryParams.join(';')}"`, r.disposition, String(r.triggerCount)].join(','),
  ),
  ...officeAliasRecords.map((a) =>
    ['office_alias', a.alias, `?action=${a.alias}->home-2`, 'retired_office_alias', 'false', 'PublicLanding (home-2 fallback)', '', a.disposition, '0'].join(','),
  ),
  ...publicPreviewRecords.map((p) =>
    ['public_preview_html', p.path, `/${path.basename(p.path)}`, 'public_html_preview', 'false', `"${p.dependency}"`, '', p.disposition, '1'].join(','),
  ),
];
fs.writeFileSync(path.join(outDir, `route-entry-return-manifest-${label}.csv`), csvRows.join('\n') + '\n', 'utf8');
console.log(`Generated ${label} route manifest: ${registeredRecords.length} routes, ${officeAliasRecords.length} aliases, ${publicPreviewRecords.length} HTML previews.`);

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');

test('TaxPayDataTable defines icon-only Filter and Download controls plus TaxPayAssessmentYearFilter and TaxPayUnifiedTableSection', () => {
  const src = read('src/components/ui/TaxPayDataTable.tsx');
  assert.match(src, /export function TaxPayTableFilterToggle/);
  assert.match(src, /export function TaxPayTableDownloadButton/);
  assert.match(src, /export function TaxPayAssessmentYearFilter/);
  assert.match(src, /export function TaxPayUnifiedTableSection/);
  assert.match(src, /taxpay-office-icon-btn/);
  assert.match(src, /<Filter\s+size=\{18\}/);
  assert.match(src, /<Download\s+size=\{18\}/);
  // Ensure Filter toggle is icon-only (no visible text span rendering label outside sr-only)
  const filterFn = src.slice(src.indexOf('export function TaxPayTableFilterToggle'), src.indexOf('export function TaxPayTableDownloadButton'));
  assert.match(filterFn, /aria-label=\{/);
  assert.match(filterFn, /title=\{/);
  assert.doesNotMatch(filterFn, /<span>\{label\}<\/span>/);
});

test('all major taxpayer table screens use TaxPayOfficeRegisterToolbar or TaxPayUnifiedTableSection with icon-only Download and zero text Export CSV buttons', () => {
  const files = [
    'src/components/screens/User1DemoExperience.tsx',
    'src/components/screens/user1-demo/User1DocumentsSection.tsx',
    'src/components/screens/user1-demo/User1ExceptionsSection.tsx',
    'src/components/screens/ReceivedPaymentNoticeRegister.tsx',
    'src/components/screens/CorrectionRequests.tsx',
    'src/components/screens/EventBasedTaxLedger.tsx',
    'src/components/screens/TaxLedger.tsx',
    'src/components/screens/PaymentHistory.tsx',
    'src/components/screens/AccountBeneficiaryHistory.tsx',
    'src/components/screens/AccountReviewHistory.tsx',
    'src/components/screens/DemoPaymentActivity.tsx',
    'src/components/screens/CertificatesView.tsx',
    'src/components/screens/NotificationsView.tsx',
    'src/components/screens/CorrectionInquiries.tsx',
    'src/components/screens/RecoveredStoryHistory.tsx',
    'src/components/screens/Beneficiaries.tsx',
    'src/components/screens/BeneficiaryProfile.tsx',
    'src/components/screens/HeadCatalogue.tsx',
    'src/components/screens/DemoServiceRecordsPanel.tsx',
    'src/components/screens/TaxpayerDashboard.tsx',
    'src/components/screens/AccountCenter.tsx',
    'src/components/screens/SessionPaymentNotifications.tsx',
    'src/components/screens/DashboardPaymentDrafts.tsx',
    'src/components/screens/TaxJourney.tsx',
    'src/components/screens/AccountSqlPaymentJourney.tsx',
    'src/components/screens/user1-demo/User1JourneyAndPrefs.tsx',
  ];

  for (const file of files) {
    const src = read(file);
    assert.doesNotMatch(src, /Export CSV|Export ledger data|Export records/, `${file} must not render text Export CSV buttons`);
    assert.match(src, /onDownload/, `${file} must wire unified icon-only onDownload`);
  }
});

test('assessment year selection lives inside table filters for year-scoped registers and is removed from User1 table toolbars and activity tab bars', () => {
  const user1 = read('src/components/screens/User1DemoExperience.tsx');
  assert.doesNotMatch(user1, /<TaxpayerActivityTabs\s+actions=\{<User1YearSelect/);
  const txListSection = user1.slice(user1.indexOf('const transactionList=<section'), user1.indexOf('const transactionList=<section') + 2600);
  assert.doesNotMatch(txListSection, /<User1YearSelect/, 'Transaction history toolbar must not render standalone User1YearSelect');

  const ayFilterScreens = [
    'src/components/screens/user1-demo/User1TransactionFiltersAndCells.tsx',
    'src/components/screens/user1-demo/User1DocumentsSection.tsx',
    'src/components/screens/user1-demo/User1ExceptionsSection.tsx',
    'src/components/screens/ReceivedPaymentNoticeRegister.tsx',
    'src/components/screens/CorrectionRequests.tsx',
    'src/components/screens/EventBasedTaxLedger.tsx',
    'src/components/screens/PaymentHistory.tsx',
    'src/components/screens/AccountBeneficiaryHistory.tsx',
    'src/components/screens/AccountReviewHistory.tsx',
    'src/components/screens/DemoPaymentActivity.tsx',
    'src/components/screens/CertificatesView.tsx',
    'src/components/screens/RecoveredStoryHistory.tsx',
    'src/components/screens/BeneficiaryProfile.tsx',
    'src/components/screens/DemoServiceRecordsPanel.tsx',
    'src/components/screens/TaxpayerDashboard.tsx',
    'src/components/screens/DashboardPaymentDrafts.tsx',
    'src/components/screens/TaxJourney.tsx',
    'src/components/screens/AccountSqlPaymentJourney.tsx',
    'src/components/screens/user1-demo/User1JourneyAndPrefs.tsx',
  ];

  for (const file of ayFilterScreens) {
    const src = read(file);
    assert.match(src, /<TaxPayAssessmentYearFilter/, `${file} must expose Assessment year as a table filter parameter`);
  }
});

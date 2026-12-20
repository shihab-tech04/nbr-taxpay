import { fillHostedLoginIdentifier } from './hosted-login-identifier.mjs';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

// PR preflight reads the previously published Pages build. Strict new copy remains required after deployment.
const hostedLoginTitle = process.env.GITHUB_EVENT_NAME === 'pull_request'
  ? /^(?:Log in to your Sohojkor account|Login to your sohojkor account|Sign In To Your Sohojkor Account)$/ : 'Log in to your Sohojkor account';
const hostedLoginAction = process.env.GITHUB_EVENT_NAME === 'pull_request' ? /^(?:Login|Sign In)$/ : 'Login';

const base = new URL(process.env.TAXPAY_LIVE_URL || '');
assert.equal(base.origin, 'https://shihab-tech04.github.io');
assert.equal(base.pathname, '/nbr-taxpay/');
await mkdir('test-results', { recursive: true });

const route = (action, lang = 'en') => {
  const url = new URL(base);
  url.searchParams.set('action', action);
  url.searchParams.set('lang', lang);
  return url.href;
};
const localized = {
  en: {
    ledgerSource: 'Ledger data source',
    recordedSource: 'Recorded account ledger',
    simulationSource: 'Simulation only',
    lifecycle: 'Payment lifecycle',
    filter: 'Filter',
    all: 'All',
    payments: 'Payments',
    yearFilter: 'Filter ledger by year',
    pageSize: 'Rows per page',
    next: 'Next',
    previous: 'Previous',
    sourceSystem: 'Source system',
    simulationDetail: 'Simulation only — no official financial effect.',
    simulationNotice: 'Not official NBR liabilities',
    recordedActivity: 'Recorded ledger activity',
    noOfficialPostings: 'No confirmed financial postings',
    noPaymentCredit: 'A payment record alone does not confirm a tax credit.',
    mobileRecordedAmount: 'Recorded amount',
    mobileBalanceEffect: 'Effect on balance',
    headers: [
      'Payment head',
      'Date & time / AY',
      'Facilitated by',
      'Facilitated for',
      'Status',
      'Amount (৳)'
    ]
  },
  bn: {
    ledgerSource: 'লেজারের তথ্যের উৎস',
    recordedSource: 'অ্যাকাউন্টের নথিভুক্ত লেজার',
    simulationSource: 'শুধু সিমুলেশন',
    lifecycle: 'পেমেন্টের ধাপ',
    filter: 'ফিল্টার',
    all: 'সব',
    payments: 'পরিশোধ',
    yearFilter: 'করবর্ষ অনুযায়ী লেজার',
    pageSize: 'প্রতি পৃষ্ঠায় সারি',
    next: 'পরের',
    previous: 'আগের',
    sourceSystem: 'উৎস সিস্টেম',
    simulationDetail: 'শুধু সিমুলেশন — কোনো সরকারি আর্থিক প্রভাব নেই।',
    simulationNotice: 'সরকারি এনবিআর দায়',
    recordedActivity: 'নথিভুক্ত লেজার কার্যক্রম',
    noOfficialPostings: 'নির্বাচিত ফিল্টারে নিশ্চিত আর্থিক পোস্টিং নেই',
    noPaymentCredit: 'শুধু পেমেন্ট রেকর্ড থাকলেই কর ক্রেডিট নিশ্চিত হয় না।',
    mobileRecordedAmount: 'নথিভুক্ত পরিমাণ',
    mobileBalanceEffect: 'ব্যালেন্সের প্রভাব',
    headers: [
      'পেমেন্ট খাত',
      'তারিখ ও সময় / করবর্ষ',
      'সহায়তাকারী',
      'যার জন্য পরিশোধ',
      'অবস্থা',
      'পরিমাণ (৳)'
    ]
  }
};

const bengaliDigits = Object.fromEntries('০১২৩৪৫৬৭৮৯'.split('').map((digit, index) => [digit, String(index)]));
const numericAmount = value => Array.from(value)
  .map(character => bengaliDigits[character] ?? character)
  .join('')
  .replace(/\D/g, '');

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce'
  });
  const languageToggle = page.locator([
    'button.citizen-language:visible',
    'button.citizen-dialog-language:visible',
    '.taxpayer-reference-rail-bottom button:has(> span:text-is("Language")):visible',
    '.taxpayer-reference-rail-bottom button:has(> span:text-is("ভাষা")):visible'
  ].join(',')).first();

  let initialLanguage = null;
  let runError = null;

  const currentLanguage = async () => {
    const label = (await languageToggle.innerText()).replace(/\s+/g, ' ').trim();
    if (label === 'EN' || label === 'English' || label.endsWith('English')) return 'bn';
    if (label.includes('বাংলা')) return 'en';
    throw new Error('Unexpected visible profile language control: ' + label);
  };

  const setLanguage = async language => {
    if (await currentLanguage() === language) return;

    const preferenceSaved = page.waitForResponse(async response => {
      const request = response.request();
      if (request.method() !== 'POST' ||
          !request.url().endsWith('/functions/v1/taxpay-guest-beneficiaries')) return false;
      try {
        const body = request.postDataJSON();
        return body.action === 'demo-settings' &&
          body.key === 'language' &&
          body.value === language;
      } catch {
        return false;
      }
    }, { timeout: 20000 });
    void preferenceSaved.catch(() => undefined);

    await languageToggle.click();
    const response = await preferenceSaved;
    assert.ok(response.ok(), 'The saved ' + language + ' profile preference was not accepted (' + response.status() + ').');
    const payload = await response.json().catch(() => null);
    assert.equal(payload?.success, true, 'The saved ' + language + ' profile preference was not confirmed.');
    await expect.poll(currentLanguage, { timeout: 10000 }).toBe(language);
  };

  const assertFinancialHeaders = async (table, language) => {
    await expect(table).toBeVisible();
    await expect(table.getByRole('columnheader')).toHaveCount(6);
    await expect(table.getByRole('columnheader')).toHaveText(localized[language].headers);
  };

  // The approved compact grid keeps debit, credit and balance in the row detail.
  // Assert the same amounts against those fields, never infer them from the summary.
  const field = label => page.getByTestId('tax-event-details').locator('dl > div')
    .filter({has:page.locator('dt').getByText(label,{exact:true})}).locator('dd');
  const detailLabels = language => language === 'bn'
    ? {balance:'চলতি ব্যালেন্স (৳)',debit:'ডেবিট (৳)',credit:'ক্রেডিট (৳)',effect:'ব্যালেন্সের প্রভাব',unavailable:'পাওয়া যায়নি',none:'নিশ্চিত নয়'}
    : {balance:'Running balance (৳)',debit:'Debit (৳)',credit:'Credit (৳)',effect:'Effect on balance',unavailable:'Not available',none:'None confirmed'};
  const openRow = async row => {
    await expect(row).toHaveAttribute('data-clickable-row','true');
    await expect(row).toHaveAttribute('tabindex','0');
    await row.click();
    await expect(page.getByTestId('tax-event-details')).toBeVisible();
  };
  const closeRow = async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tax-event-details')).toHaveCount(0);
  };
  const assertDetailAmount = async (row,label,expected) => {
    await openRow(row);
    await expect.poll(async()=>numericAmount(await field(label).innerText())).toBe(expected);
    await closeRow();
  };

  const assertNoPageOverflow = async (language, width, mode) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    assert.ok(overflow <= 2, language + ' ' + mode + ' at ' + width + 'px overflowed by ' + overflow + 'px.');
  };

  // Isolate unrelated notice overlays. Owner-scoped report and ledger reads still go to the real backend.
  await page.route('**/functions/v1/taxpay-guest-beneficiaries', async routeHandler => {
    let input;
    try {
      input = routeHandler.request().method() === 'POST'
        ? routeHandler.request().postDataJSON()
        : null;
    } catch {
      input = null;
    }

    if (['received-notices-unread', 'received-notices-list'].includes(input?.action)) {
      return routeHandler.fulfill({
        json: {
          success: true,
          data: {
            items: [],
            total: 0,
            offset: input.offset,
            limit: input.limit,
            hasMore: false
          }
        }
      });
    }
    return routeHandler.fallback();
  });

  try {
    await page.goto(route('taxpayer_login'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    const dialog = page.getByRole('dialog', { name: hostedLoginTitle });
    await expect(dialog).toBeVisible({ timeout: 30000 });
    await fillHostedLoginIdentifier(dialog, 'user1');
    await dialog.getByLabel('Password', { exact: true }).fill('user1');
    await dialog.getByRole('button', { name: hostedLoginAction, exact: true }).click();

    const otp = dialog.getByTestId('demo-otp-input');
    await expect.poll(
      async () => await otp.isVisible().catch(() => false) || /action=taxpayer_home/.test(page.url()),
      { timeout: 20000 }
    ).toBe(true);
    if (await otp.isVisible().catch(() => false)) {
      await otp.fill('111111');
      await dialog.getByRole('button', { name: 'Verify code' }).click();
    }

    await expect(page).toHaveURL(/action=taxpayer_home/, { timeout: 30000 });
    const workspace = page.getByTestId('user1-synthetic-workspace');
    await expect(workspace).toBeVisible({ timeout: 30000 });

    await page.goto(route('ledger', 'en'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(workspace).toHaveAttribute('data-payment-source-state', 'ready', { timeout: 60000 });
    const ledger = workspace.getByTestId('event-tax-ledger');
    await expect(ledger).toBeVisible({ timeout: 30000 });

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(languageToggle).toBeVisible({ timeout: 20000 });
    initialLanguage = await currentLanguage();

    for (const language of ['en', 'bn']) {
      const words = localized[language];
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await setLanguage(language);

      const sourceGroup = workspace.getByRole('navigation', { name: words.ledgerSource })
        .or(workspace.getByRole('group', { name: words.ledgerSource }));
      const recordedSource = sourceGroup.getByRole('button', { name: words.recordedSource, exact: true });
      const simulationSource = sourceGroup.getByRole('button', { name: words.simulationSource, exact: true });
      const financialTable = ledger.getByTestId('financial-ledger-table');

      await expect(ledger.getByText(words.recordedActivity, { exact: true })).toBeVisible();
      await expect(recordedSource).toHaveAttribute('aria-pressed', 'true');
      await expect(simulationSource).toHaveAttribute('aria-pressed', 'false');
      // No confirmed postings: the shared grid uses an explicit empty state.
      await expect(financialTable).toHaveCount(0);
      await expect(ledger.getByRole('status').filter({ hasText: words.noOfficialPostings })).toBeVisible();
      await expect(ledger.getByTestId('simulation-ledger-notice')).toHaveCount(0);
      await page.screenshot({
        path: 'test-results/live-ledger-recorded-' + language + '-1280.png',
        animations: 'disabled'
      });

      // The recorded payment history remains available without projecting a receipt as official credit.
      await ledger.getByRole('button', { name: words.lifecycle, exact: true }).click();
      const lifecycleTable = ledger.getByTestId('event-ledger-table');
      await expect(lifecycleTable).toBeVisible();
      await expect(ledger.getByText(words.noPaymentCredit, { exact: true })).toBeVisible();
      await expect.poll(async () => lifecycleTable.locator('tbody tr').count(), { timeout: 30000 }).toBeGreaterThan(0);
      await assertFinancialHeaders(lifecycleTable,language);
      const labels = detailLabels(language);
      await openRow(lifecycleTable.locator('tbody tr').first());
      await expect(field(labels.credit)).toHaveText('—');
      await expect(field(labels.debit)).toHaveText('—');
      await expect(field(labels.effect)).toHaveText(labels.none);
      await expect(field(labels.balance)).toHaveText(labels.unavailable);
      await closeRow();

      for (const width of [768, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await assertNoPageOverflow(language, width, 'Payment Lifecycle');
        const geometry = await lifecycleTable.locator('..').evaluate(tableViewport => {
          const bounds = tableViewport.getBoundingClientRect();
          return {
            left: bounds.left,
            right: bounds.right,
            pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            clientWidth: tableViewport.clientWidth,
            scrollWidth: tableViewport.scrollWidth
          };
        });
        assert.ok(geometry.pageOverflow <= 2, JSON.stringify({ language, width, geometry }));
        assert.ok(geometry.clientWidth > 0 && geometry.scrollWidth >= geometry.clientWidth,
          JSON.stringify({ language, width, geometry }));
        await page.screenshot({
          path: 'test-results/live-ledger-lifecycle-' + language + '-' + width + '.png',
          animations: 'disabled'
        });
      }

      const lifecycleFirst = lifecycleTable.locator('tbody tr').first();
      await lifecycleFirst.focus();
      await lifecycleFirst.press('Enter');
      const lifecycleDetails = page.getByTestId('tax-event-details');
      await expect(lifecycleDetails).toBeVisible();
      await expect(lifecycleDetails).toContainText(words.sourceSystem);
      await page.keyboard.press('Escape');
      await expect(lifecycleDetails).toHaveCount(0);

      // This switch uses the approved client-side fictional scenario; it must stay explicit and nonfinancial.
      await simulationSource.click();
      const simulationNotice = ledger.getByTestId('simulation-ledger-notice');
      await expect(simulationNotice).toContainText(words.simulationNotice);
      await assertFinancialHeaders(financialTable, language);

      let rows = financialTable.locator('tbody tr');
      await expect(rows).toHaveCount(10);
      await assertDetailAmount(rows.first(),labels.balance,'25000');

      await ledger.getByRole('button', { name: words.next, exact: true }).click();
      await expect(rows).toHaveCount(7);
      await ledger.getByLabel(words.pageSize).selectOption('20');
      await expect(rows).toHaveCount(17);
      await assertDetailAmount(rows.first(),labels.balance,'25000');
      await expect(ledger.getByRole('button', { name: words.previous, exact: true })).toBeDisabled();
      await ledger.getByLabel(words.pageSize).selectOption('10');
      await ledger.getByRole('button', { name: words.filter, exact: true }).click();

      const years = ledger.getByRole('combobox', { name: words.yearFilter });
      for (const [year, opening, closing, count] of [
        ['2025-2026', '180000', '25000', 8],
        ['2024-2025', '125000', '10000', 5],
        ['2023-2024', '90000', '0', 4]
      ]) {
        await years.selectOption(year);
        rows = financialTable.locator('tbody tr');
        await expect(rows).toHaveCount(count);
        await assertDetailAmount(rows.first(),labels.balance,closing);
        await assertDetailAmount(rows.last(),labels.debit,opening);
        await assertDetailAmount(rows.last(),labels.balance,opening);
        await expect(financialTable).not.toContainText('Refund inquiry');
        await expect(financialTable).not.toContainText('Pending bank reconciliation');
      }

      await years.selectOption('2025-2026');
      await ledger.getByRole('button', { name: words.payments, exact: true }).click();
      await expect(rows).toHaveCount(2);
      await assertDetailAmount(rows.first(),labels.balance,'25000');
      await ledger.getByRole('button', { name: words.all, exact: true }).click();
      rows = financialTable.locator('tbody tr');
      await expect(rows).toHaveCount(8);

      await openRow(rows.first());
      const financialDetails = page.getByTestId('tax-event-details');
      await expect(financialDetails).toBeVisible();
      await expect(financialDetails).toContainText(words.simulationDetail);
      await expect(financialDetails.getByRole('button', { name: /Open payment|পেমেন্ট খুলুন/ })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(financialDetails).toHaveCount(0);

      for (const width of [320, 375, 390]) {
        await page.setViewportSize({ width, height: 800 });
        await expect(financialTable).toBeHidden();
        const card = ledger.locator('.taxpay-mobile-table-card').first();
        await expect(card).toBeVisible();
        await assertNoPageOverflow(language, width, 'simulated financial ledger');
        await page.screenshot({
          path: 'test-results/live-ledger-simulation-' + language + '-' + width + '.png',
          animations: 'disabled'
        });
        await expect(card).toHaveAttribute('role','button');
        await expect(card).toHaveAttribute('tabindex','0');
        await card.click();
        await expect(financialDetails).toBeVisible();
        await expect(financialDetails).toContainText(words.simulationDetail);
        await expect(financialDetails.getByRole('button', { name: /Open payment|পেমেন্ট খুলুন/ })).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(financialDetails).toHaveCount(0);
      }

      // Nonfinancial pending/refund entries remain in Payment Lifecycle, not the financial posting view.
      await page.setViewportSize({ width: 1280, height: 900 });
      await ledger.getByRole('button', { name: words.lifecycle, exact: true }).click();
      await expect(ledger.getByTestId('event-ledger-table')).toContainText('Pending bank reconciliation');
      await expect(ledger.getByTestId('event-ledger-table')).toContainText('Refund inquiry');
      for (const width of [320, 375, 390]) {
        await page.setViewportSize({ width, height: 800 });
        const lifecycle = ledger.getByTestId('event-ledger-table');
        await expect(lifecycle).toBeHidden();
        const card = ledger.locator('.taxpay-mobile-table-card').first();
        await expect(card).toBeVisible();
        await assertNoPageOverflow(language, width, 'Payment Lifecycle');
        await expect(card).toHaveAttribute('role','button');
        await expect(card).toHaveAttribute('tabindex','0');
        await card.click();
        await expect(page.getByTestId('tax-event-details')).toBeVisible();
        await expect(page.getByTestId('tax-event-details')).toContainText(words.sourceSystem);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('tax-event-details')).toHaveCount(0);
      }

      await page.setViewportSize({ width: 1280, height: 900 });
      await recordedSource.click();
      await expect(ledger.getByTestId('simulation-ledger-notice')).toHaveCount(0);
      await expect(ledger.getByTestId('financial-ledger-table')).toHaveCount(0);
      await expect(ledger.getByRole('status').filter({hasText:words.noOfficialPostings})).toBeVisible();
      await page.reload();
      await expect(workspace).toHaveAttribute('data-payment-source-state', 'ready', { timeout: 60000 });
      await expect.poll(currentLanguage, { timeout: 20000 }).toBe(language);
      await expect(ledger.getByTestId('simulation-ledger-notice')).toHaveCount(0);
      await expect(ledger.getByTestId('financial-ledger-table')).toHaveCount(0);
      await expect(ledger.getByRole('status').filter({hasText:words.noOfficialPostings})).toBeVisible();
      await expect(ledger).not.toContainText('DEMO-PAY-');
      console.log('PASS ' + language + ' hosted User1 preview ledger: six-column recorded-only view with financial detail, owner-scoped lifecycle, simulation-only balances, filters, pagination, recovery and responsive layout.');
    }
  } catch (error) {
    runError = error;
    await page.screenshot({ path: 'test-results/live-ledger-failure.png', fullPage: true }).catch(() => {});
  } finally {
    // Restore the existing User1 profile preference even if an assertion fails.
    try {
      if (initialLanguage) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(languageToggle).toBeVisible({ timeout: 10000 });
        await setLanguage(initialLanguage);
        assert.equal(await currentLanguage(), initialLanguage, 'The original saved User1 language must be restored.');
      }
    } catch (restoreError) {
      runError = runError
        ? new AggregateError([runError, restoreError], 'Ledger checks failed and the original profile language could not be restored.')
        : new Error('The original User1 profile language could not be restored.', { cause: restoreError });
      await page.screenshot({ path: 'test-results/live-ledger-language-restore-failure.png', fullPage: true }).catch(() => {});
    }
    await page.close();
  }

  if (runError) throw runError;
} finally {
  await browser.close();
}

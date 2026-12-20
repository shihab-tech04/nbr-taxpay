import { hostedLoginIdentifier, fillHostedLoginIdentifier } from './hosted-login-identifier.mjs';
import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

// PR preflight reads the previously published Pages build. Strict new copy remains required after deployment.
const hostedLoginTitle = process.env.GITHUB_EVENT_NAME === 'pull_request'
  ? /^(?:Log in to your Sohojkor account|Login to your sohojkor account|Sign In To Your Sohojkor Account)$/ : 'Log in to your Sohojkor account';
const hostedLoginAction = process.env.GITHUB_EVENT_NAME === 'pull_request' ? /^(?:Login|Sign In)$/ : 'Login';

const pageUrl = process.env.TAXPAY_LIVE_URL;
if (!pageUrl) throw new Error('TAXPAY_LIVE_URL is required');
const base = new URL(pageUrl);
if (base.protocol !== 'https:' || base.hostname !== 'shihab-tech04.github.io' || !base.pathname.startsWith('/nbr-taxpay/')) {
  throw new Error('Live readback must target the configured TaxPay Pages site');
}
await mkdir('test-results', { recursive: true });

const browser = await chromium.launch({ headless: true });
 
// Repeated CI smoke runs must not download megabytes of public CMS artwork.
// This guard applies only to verification browsers, not to the published app.
// The image onError path uses the existing bundled fallback artwork; all
// payment/API/auth traffic remains subject to the existing test assertions.
const openBudgetSafePage = async options => {
  const page = await browser.newPage(options);
  await page.route(
    'https://eyqhoavnitkrajvyqvxn.supabase.co/storage/v1/object/public/**',
    route => route.abort('blockedbyclient'),
  );
  return page;
};
try {
  for (const [name, viewport, isMobile] of [
    ['desktop', { width: 1280, height: 850 }, false],
    ['mobile', { width: 375, height: 812 }, true]
  ]) {
    const page = await openBudgetSafePage({ viewport, isMobile, hasTouch: isMobile });
    const url = new URL(base);
    url.searchParams.set('action','taxpayer_home');
    await page.goto(url.toString(), {waitUntil:'domcontentloaded',timeout:45_000});
    await expect(page.locator('#public-home-title')).toBeVisible({timeout:30_000});
    await expect(page.getByRole('heading',{name:'Private taxpayer workspace'})).toHaveCount(0);
    const dialog=page.getByRole('dialog',{name: hostedLoginTitle});
    await expect(dialog).toBeVisible({timeout:30_000});
    await expect(page.getByTestId('user1-synthetic-workspace')).toHaveCount(0);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    if(overflow>2)throw new Error('Private entry overflow: '+overflow+'px');

    {
      // The published private-route entry now opens the existing approved
      // sign-in dialog directly; there is no duplicate intermediate gate.
      await expect(dialog).toBeVisible();
      await expect((await hostedLoginIdentifier(dialog)).field).toBeVisible();
      await expect(dialog.getByLabel('Password',{exact:true})).toBeVisible();
      await expect(dialog.getByRole('textbox',{name:'Email address'})).toHaveCount(0);
      await fillHostedLoginIdentifier(dialog, 'user1');
      await dialog.getByLabel('Password',{exact:true}).fill('user1');
      await dialog.getByRole('button',{name: hostedLoginAction, exact: true}).click();
      // The approved first-sign-in OTP checkpoint must complete before
      // verifying the private dashboard route; never bypass the login flow.
      const demoOtp = dialog.getByTestId('demo-otp-input');
      await expect.poll(async () =>
        await demoOtp.isVisible().catch(() => false) || /action=taxpayer_home/.test(page.url()),
        {timeout:15_000}
      ).toBe(true);
      if (await demoOtp.isVisible().catch(() => false)) {
        await demoOtp.fill('111111');
        await dialog.getByRole('button',{name:'Verify code'}).click();
      }
      // A real edge-backed preview login may take longer than Playwright's
      // default five seconds on a cold mobile session. Do not skip login:
      // require successful navigation, and preserve visible failure evidence.
      try {
        await expect(page).toHaveURL(/action=taxpayer_home/,{timeout:30_000});
      } catch(error) {
        const messages=await dialog.getByRole('alert').allTextContents().catch(()=>[]);
        const buttonDisabled=await dialog.getByRole('button',{name: hostedLoginAction, exact: true}).isDisabled().catch(()=>false);
        await page.screenshot({path:'test-results/live-auth-login-failure-'+name+'.png',fullPage:true}).catch(()=>{});
        throw new Error('Live '+name+' sign-in did not complete: '+JSON.stringify({
          url:page.url(),messages,buttonDisabled
        }),{cause:error});
      }
      await expect(page.getByRole('heading',{name:/^(Your tax overview|আপনার করের সারসংক্ষেপ)$/})).toBeVisible();
      // Only a deployed build can certify the NEW dashboard UI. PR preflight
      // runs against the older published version and must not pre-approve it.
      if(process.env.GITHUB_EVENT_NAME!=='pull_request'){
        // Production-only: assert the CURRENT approved fictional-account overview,
        // not removed legacy bento metrics or unverified Treasury totals.
        const workspace=page.getByTestId('user1-synthetic-workspace');
        await expect(workspace).toBeVisible({timeout:30_000});
        await expect(workspace).toHaveAttribute('data-dashboard-view','true');
        await expect(page.getByRole('region',{name:/Payment and request summary|পেমেন্ট ও আবেদনের সারসংক্ষেপ/})).toBeVisible();
        await expect(workspace).toHaveAttribute('data-payment-source-state','ready',{timeout:30000});
        const analytics=page.getByTestId('dashboard-payment-analytics');
        await expect(analytics).toBeVisible();
        await expect(analytics).toHaveAttribute('data-chart-source','recorded');
        await expect(analytics.getByTestId('dashboard-chart-source')).toHaveCount(0);
        // Populated SQL retains its existing chart layout; empty SQL uses its
        // approved empty state, never hardcoded example totals or identities.
        if(await analytics.getAttribute('data-empty')==='true'){
          await expect(analytics.getByText(/No itemized account payments|চার্টে দেখানোর মতো/)).toBeVisible();
        }else{
          const beneficiaryBreakdown = analytics.getByTestId('dashboard-beneficiary-breakdown');
          const roleBreakdown = analytics.getByTestId('dashboard-role-breakdown');
          const relationshipHeading = /^(Payment relationships|পেমেন্টের সম্পর্ক)$/;
          for (const breakdown of [beneficiaryBreakdown, roleBreakdown]) {
            await expect(breakdown).toBeVisible();
            await expect(breakdown.getByRole('heading',{name:relationshipHeading})).toBeVisible();
          }
        }
        await expect(workspace.getByText(/DEMO-PAY-|DEMO-ETDS-|DEMO-REFUND-/)).toHaveCount(0);
        await expect(workspace.getByRole('heading',{name:/^(My tax journey|আমার কর যাত্রা)$/})).toBeVisible();
        const yearSelect=page.getByRole('combobox',{name:/Assessment year|করবর্ষ/});
        await yearSelect.selectOption('2025-2026');
        await expect(yearSelect).toHaveValue('2025-2026');
        await page.screenshot({path:'test-results/live-dashboard-category-breakdown-'+name+'.png',fullPage:true});
      }
      const beneficiaryUrl=new URL(base);
      beneficiaryUrl.searchParams.set('action','beneficiaries');
      await page.goto(beneficiaryUrl.toString(),{waitUntil:'domcontentloaded',timeout:45_000});
      await expect(page.getByTestId('beneficiaries-page')).toBeVisible();
      await page.reload();
      await expect(page.getByTestId('beneficiaries-page')).toBeVisible();
      await expect(page.getByRole('dialog',{name: hostedLoginTitle})).toHaveCount(0);
      await page.screenshot({path:'test-results/live-auth-restored-'+name+'.png',fullPage:true});
    }
    await page.close();

    // Only the already-published Pages bundle can certify MOBILE public navigation LIVE.
    // PR preflight must not assert this against the previously published version.
    if (isMobile && process.env.GITHUB_EVENT_NAME !== 'pull_request') {
      const publicMobile = await openBudgetSafePage({ viewport, isMobile, hasTouch: true });
      const mobileUrl = new URL(base);
      mobileUrl.searchParams.set('action','user_guide');
      await publicMobile.goto(mobileUrl.toString(), {waitUntil:'domcontentloaded',timeout:45_000});
      const shell = publicMobile.getByTestId('public-unified-shell');
      await expect(shell).toBeVisible({timeout:30_000});
      await expect(shell).toHaveAttribute('data-viewport','mobile');
      const header = publicMobile.getByTestId('unified-top-nav');
      await expect(header).toBeVisible();
      await expect(header.getByTestId('home2-header-brand')).toBeVisible();
      await expect(header.getByTestId('unified-nav-language')).toBeVisible();
      await expect(header.getByRole('button',{name:'Login',exact:true})).toBeVisible();
      await expect(header.getByRole('button',{name:'Notifications'})).toHaveCount(0);
      await expect(header.getByRole('button')).toHaveCount(2);
      const publicDock = publicMobile.getByTestId('public-unified-bottom-nav');
      await expect(publicDock).toBeVisible();
      for(const item of ['Home','Guide','Report','Pay tax'])
        await expect(publicDock.getByRole('button',{name:item,exact:true})).toBeVisible();
      await expect(publicDock.getByRole('button',{name:'Beneficiaries'})).toHaveCount(0);
      const frame = await publicMobile.evaluate(()=>{
        const brand = document.querySelector('[data-testid="home2-header-brand"]')?.getBoundingClientRect();
        const headerButtons = Array.from(document.querySelectorAll('[data-testid="unified-top-nav"] button')).map(btn => btn.getBoundingClientRect());
        const dock = document.querySelector('[data-testid="public-unified-bottom-nav"]')?.getBoundingClientRect();
        return {
          brandClearsLogin: Boolean(brand && headerButtons.length === 2 && headerButtons.every(rect => brand.right <= rect.left + 2 && rect.right <= innerWidth + 2)),
          dockVisibleInViewport: Boolean(dock && dock.bottom <= innerHeight + 2 && dock.left >= -2 && dock.right <= innerWidth + 2),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      if(!frame.brandClearsLogin || !frame.dockVisibleInViewport || frame.overflow>2)
        throw new Error('Live public mobile navigation parity regression: '+JSON.stringify(frame));
      const payButton = publicDock.getByRole('button',{name:'Pay tax',exact:true});
      await payButton.click();
      const payDialog=publicMobile.getByRole('dialog',{name:'Pay Tax'});
      await expect(payDialog).toBeVisible();
      await publicMobile.keyboard.press('Escape');
      await expect(payDialog).toHaveCount(0);
      await publicMobile.getByRole('button',{name:'Open payment services',exact:true}).click();
      const payChoice=publicMobile.getByRole('dialog',{name:'Pay Tax'});
      await expect(payChoice).toBeVisible();
      await expect(payChoice.locator('[data-payer-relationship]')).toHaveCount(2);
      const choiceBox=await payChoice.boundingBox();
      if(!choiceBox || choiceBox.height>=viewport.height*.8)
        throw new Error('Live mobile Pay Tax first choice has excessive blank height');
      await payChoice.getByRole('button',{name:'Close payment services'}).click();
      await publicMobile.screenshot({path:'test-results/live-auth-public-mobile-nav-'+name+'.png',fullPage:false});
      await publicMobile.close();
    }

    // A post-deploy check of the actual published bundle, not a PR preview.
    // Keep the pre-merge readback compatible with the older currently-live UI.
    if (process.env.GITHUB_EVENT_NAME !== 'pull_request') {
      const guestPayment = await openBudgetSafePage({ viewport, isMobile, hasTouch: isMobile });
      const guestPaymentUrl = new URL(base);
      guestPaymentUrl.searchParams.set('action', 'guest');
      await guestPayment.goto(guestPaymentUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await guestPayment.locator('#guest-payer-other').check();
      await expect(guestPayment.getByTestId('saved-beneficiary-picker')).toHaveCount(0);
      await expect(guestPayment.locator('#guest-tin')).toBeVisible();
      await guestPayment.screenshot({ path: `test-results/live-auth-guest-no-beneficiaries-${name}.png`, fullPage: true });
      await guestPayment.close();
    }

    // Beneficiaries are private in the already-live baseline as well as the
    // candidate release. Enforce the same signed-out boundary in both PR
    // preflight and the deployed production browser check.
    const beneficiaries = await openBudgetSafePage({ viewport, isMobile, hasTouch: isMobile });
    const beneficiariesUrl = new URL(base);
    beneficiariesUrl.searchParams.set('action', 'beneficiaries');
    await beneficiaries.goto(beneficiariesUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    const beneficiaryModal = beneficiaries.locator('.taxpay-modal.taxpayer-login-modal');
    const requireBeneficiaryModal = process.env.TAXPAY_REQUIRE_BENEFICIARIES_MODAL === '1';
    // Lazy-loaded private routes may show a loading fallback after
    // DOMContentLoaded. Wait for an actual authenticated-entry boundary
    // before checking the required newer modal or approved older gate.
    if (!requireBeneficiaryModal) {
      await expect.poll(async () => await beneficiaryModal.isVisible() ||
        await beneficiaries.getByRole('heading', { name: 'Private taxpayer workspace' }).isVisible(),
        { timeout: 30_000, message: 'Signed-out Beneficiaries require a login gate' }).toBe(true);
    }
    if (requireBeneficiaryModal || await beneficiaryModal.isVisible()) {
      await expect(beneficiaryModal).toBeVisible({ timeout: 30_000 });
      await expect(beneficiaryModal).toHaveCount(1);
      await expect((await hostedLoginIdentifier(beneficiaryModal)).field).toBeVisible();
      await expect(beneficiaries.getByRole('heading', { name: 'Private taxpayer workspace' })).toHaveCount(0);
    } else {
      // PR preflight checks the previous live version; it may still show the
      // legacy gate. The deployed production check *requires* the modal.
      await expect(beneficiaries.getByRole('heading', { name: 'Private taxpayer workspace' })).toBeVisible({ timeout: 30_000 });
      await expect(beneficiaries.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', /action=taxpayer_login/);
    }
    await expect(beneficiaries.getByTestId('beneficiaries-page')).toHaveCount(0);
    await expect(beneficiaries.locator('.taxpayer-reference-rail')).toHaveCount(0);
    await expect(beneficiaries.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Beneficiaries' })).toHaveCount(0);
    beneficiariesUrl.searchParams.set('lang', 'bn');
    await beneficiaries.goto(beneficiariesUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    if (!requireBeneficiaryModal) {
      await expect.poll(async () => await beneficiaryModal.isVisible() ||
        await beneficiaries.getByRole('heading', { name: 'করদাতার ব্যক্তিগত তথ্য' }).isVisible(),
        { timeout: 30_000, message: 'Signed-out Bengali Beneficiaries require a login gate' }).toBe(true);
    }
    if (requireBeneficiaryModal || await beneficiaryModal.isVisible()) {
      await expect(beneficiaryModal).toBeVisible({ timeout: 30_000 });
      await expect((await hostedLoginIdentifier(beneficiaryModal, 'bn')).field).toBeVisible();
      await expect(beneficiaries.getByRole('heading', { name: 'করদাতার ব্যক্তিগত তথ্য' })).toHaveCount(0);
    } else {
      await expect(beneficiaries.getByRole('heading', { name: 'করদাতার ব্যক্তিগত তথ্য' })).toBeVisible({ timeout: 30_000 });
      await expect(beneficiaries.getByRole('link', { name: 'সাইন ইন' })).toHaveAttribute('href', /action=taxpayer_login/);
    }
    await expect(beneficiaries.getByTestId('beneficiaries-page')).toHaveCount(0);
    const beneficiaryOverflow = await beneficiaries.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (beneficiaryOverflow > 2) throw new Error(`Live ${name} Beneficiaries gate overflow: ${beneficiaryOverflow}px`);
    await beneficiaries.screenshot({ path: 'test-results/live-beneficiaries-' + name + '.png', fullPage: true });
    await beneficiaries.close();

    // Check the signed-out navigation without changing hosted payment data.
    // Keep session-scoped event reads available by direct link, not a guest bell.
    // Mock only the two SQL-backed read endpoints; never emulate a settlement.
    const guest = await openBudgetSafePage({ viewport, isMobile, hasTouch: isMobile });
    const sessionId = '22222222-2222-4222-8222-222222222222';
    const paymentId = '33333333-3333-4333-8333-333333333333';
    await guest.addInitScript(session => {
      sessionStorage.setItem('taxpay-guest-simulation-session', session);
      sessionStorage.setItem('taxpay-guest-story-payment', 'true');
    }, sessionId);
    await guest.route('**/functions/v1/demo-story1-taxpay/notifications?**', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [{ id: 10, paymentId, type: 'SIMULATED_PAYMENT_SUCCESS', createdAt: '2026-10-24T10:00:00Z' }] })
    }));
    await guest.route('**/functions/v1/demo-story1-taxpay/payments?**', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { items: [{ id: paymentId, service: 'TAX_WITH_RETURN', amountMinor: 125050, status: 'SIMULATED_SUCCESS', createdAt: '2026-10-24T10:00:00Z' }], total: 1 } })
    }));
    const guestUrl = new URL(base);
    // Verify the public shell shows no notification entry at any viewport.
    guestUrl.searchParams.set('action', 'head_catalogue');
    await guest.goto(guestUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    const publicHeader = guest.getByRole('banner').first();
    await expect(publicHeader).toBeVisible({ timeout: 15_000 });
    if (process.env.GITHUB_EVENT_NAME !== 'pull_request') {
      await expect(guest.locator('.citizen-header__notification')).toHaveCount(0);
      await expect(guest.locator('.citizen-corner--top-right')).toHaveCount(0);
      await expect(publicHeader.getByRole('button', { name: /notification|বিজ্ঞপ্তি/i })).toHaveCount(0);
    }
    // A direct route retains historical session-only payment records without
    // displaying private account notifications in the signed-out navigation.
    guestUrl.searchParams.set('action', 'payment_notifications');
    await guest.goto(guestUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await expect(guest).toHaveURL(/action=payment_notifications/);
    await expect(guest.getByRole('heading', { name: 'Payment notifications', level: 1 })).toBeVisible();
    await expect(guest.getByRole('heading', { name: 'Payment record saved', level: 2 })).toBeVisible();
    await expect(guest.locator('p:visible').filter({ hasText: 'Amount: ৳1,250.50' }).first()).toBeVisible();
    await expect(guest.locator('p:visible').filter({ hasText: paymentId }).first()).toBeVisible();
    await expect(guest.getByRole('heading', { name: 'Private taxpayer workspace' })).toHaveCount(0);
    await guest.screenshot({ path: `test-results/live-auth-guest-session-record-${name}.png`, fullPage: true });
    await guest.close();
  }
  console.log('PASS: private route auth boundary, guest notification controls hidden, signed-out Beneficiaries gate, and session-only payment record readback at desktop/mobile widths');
} finally {
  await browser.close();
}

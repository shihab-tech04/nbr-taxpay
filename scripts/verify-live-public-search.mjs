import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const liveUrl = process.env.TAXPAY_LIVE_URL;
if (!liveUrl) throw new Error('TAXPAY_LIVE_URL is required');
const base = new URL(liveUrl);
if (base.protocol !== 'https:' || base.hostname !== 'shihab-tech04.github.io' || !base.pathname.startsWith('/nbr-taxpay/')) {
  throw new Error('Search readback must target the actual TaxPay Pages production URL');
}
await mkdir('test-results', { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const [name, viewport, mobile] of [
    ['desktop', { width: 1280, height: 850 }, false],
    ['mobile', { width: 375, height: 812 }, true],
  ]) {
    const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile });
  // Budget guard: live readback tests use bundled image fallback rather than remote CMS bytes.
  await page.route('https://eyqhoavnitkrajvyqvxn.supabase.co/storage/v1/object/public/**', route => route.abort('blockedbyclient'));
    const url = new URL(base);
    url.searchParams.set('action', 'home-2');
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    const home2 = page.getByTestId('home2-root');
    await expect(home2).toBeVisible({ timeout: 30_000 });
    const hero = page.getByRole('region', { name: 'Tax payment service banners' });
    const pay = hero.getByRole('button', { name: 'Pay income tax', exact: true });
    await expect(pay).toBeVisible();
    await expect(pay).toContainText('Pay income tax');
    await pay.click();
    const access = page.getByRole('dialog', { name: 'Pay Tax' });
    await expect(access).toBeVisible();
    await access.getByRole('button', { name: 'Close payment services' }).click();
    console.log('PASS: deployed R07 English income tax hero and unchanged chooser ' + name);

    const search = home2.getByTestId('home2-reference');
    await expect(search).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#public-how-it-works')).toHaveCount(0);
    await expect(page.locator('#public-faq')).toHaveCount(0);
    await expect(home2.locator('[data-benefit]')).toHaveCount(7);
    await page.evaluate(async () => { await document.fonts.ready; });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 2) throw new Error(`Live ${name} public search horizontal overflow: ${overflow}px`);
    await page.screenshot({ path: `test-results/live-search-${name}.png`, fullPage: true });

    await search.fill('TKN-882190');
    await search.press('Enter');
    await expect(page).toHaveURL(/action=verify/);
    const receiptModal = page.getByRole('dialog', { name: 'Payment status & receipt' });
    await expect(receiptModal).toBeVisible();
    await expect(receiptModal.locator('.receipt-view--embedded')).toContainText('TKN-882190');
    await expect(home2).toBeVisible();
    if (page.url().includes('TKN-882190')) throw new Error('Reference leaked into live URL');
    await receiptModal.getByRole('button', { name: 'Close modal' }).click();
    await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

    url.searchParams.set('lang', 'bn');
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    const bnHero = page.getByRole('region', { name: 'কর পরিশোধের সেবা ব্যানার' });
    const bnPay = bnHero.getByRole('button', { name: 'আয়কর পরিশোধ করুন', exact: true });
    await expect(bnPay).toBeVisible();
    await expect(bnPay).toContainText('আয়কর পরিশোধ করুন');
    await page.evaluate(async () => { await document.fonts.ready; });
    if (await bnPay.evaluate(el => el.scrollWidth - el.clientWidth) > 2) throw new Error('R07 Bengali hero CTA overflow');
    console.log('PASS: deployed R07 Bengali income tax hero ' + name);
    await page.close();
  }
  console.log('PASS: deployed canonical Home2 public search, receipt modal, responsive bounds and EN/BN hero remain functional');
} finally {
  await browser.close();
}

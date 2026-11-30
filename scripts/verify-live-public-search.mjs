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
    url.searchParams.set('action', 'landing');
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    const hero = page.getByRole('region',{name:'Tax payment service banners'});
    const pay = hero.getByRole('button',{name:'Pay Income Tax',exact:true});
    await expect(pay).toBeVisible();
    await expect(pay).toContainText('Pay Income Tax');
    await pay.click();
    const access = page.getByRole('dialog',{name:'Pay Tax'});
    await expect(access).toBeVisible();
    await access.getByRole('button',{name:'Close payment services'}).click();
    console.log('PASS: deployed R07 English income tax hero and unchanged chooser '+name);
    const search = page.getByRole('searchbox', { name: 'Search payment records by reference' });
    const section = page.getByRole('region', { name: 'Find a payment record' });
    await expect(section).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#public-how-it-works')).toBeHidden();
    await expect(page.locator('#public-faq')).toBeHidden();
    await expect(page.locator('.public-benefits__item')).toHaveCount(6);
    await page.evaluate(async () => { await document.fonts.ready; });
    // Measure the immediate following section, not the footer. On mobile the
    // footer follows six responsive benefit cards and can move independently
    // while CMS artwork or fonts finish loading. That movement does not mean
    // the absolutely positioned search popover has resized its own card.
    const cardHeightBefore = await section.evaluate(element => element.getBoundingClientRect().height);
    const gapBefore = await page.evaluate(() => {
      const card = document.querySelector('.public-record-discovery').getBoundingClientRect();
      return document.querySelector('.public-benefits').getBoundingClientRect().top - card.bottom;
    });
    await search.focus();
    await expect(section.getByRole('heading', { name: 'Example reference numbers' })).toBeVisible();
    await expect(section.locator('.public-record-suggestions__examples button')).toHaveCount(3);
    await search.fill('TKN-882190');
    await expect(section.getByRole('heading', { name: 'Matching references' })).toBeVisible();
    const matchingGroup = section.locator('.public-record-suggestions__group:not(.public-record-suggestions__examples)');
    await expect(matchingGroup.getByRole('button', { name: /TKN-882190/ })).toBeVisible();
    await expect(section.locator('.public-record-suggestions__examples')).toHaveCount(1);
    await expect(section.locator('.public-record-discovery__heading svg')).toHaveCount(0);
    await expect(section.getByText('Search by challan, token or transaction reference.')).toBeVisible();
    await expect(section.getByText(/For guest-payment records/)).toHaveCount(0);
    const flow = await section.evaluate(element => {
      const list = element.querySelector('.public-record-suggestions');
      const field = element.querySelector('.public-record-search');
      return {
        floating: getComputedStyle(list).position === 'absolute',
        belowInput: list.getBoundingClientRect().top >= field.getBoundingClientRect().bottom,
        cardHeight: element.getBoundingClientRect().height,
        gapToNext: document.querySelector('.public-benefits').getBoundingClientRect().top - element.getBoundingClientRect().bottom,
        dropdownOutsideCard: list.getBoundingClientRect().bottom > element.getBoundingClientRect().bottom,
      };
    });
    if (!flow.floating || !flow.belowInput || !flow.dropdownOutsideCard ||
        Math.abs(flow.cardHeight - cardHeightBefore) > 1 ||
        Math.abs(flow.gapToNext - gapBefore) > 1) {
      throw new Error(`Live ${name} search dropdown resized the card or detached from input: ${JSON.stringify(flow)}`);
    }
    const resultOption = matchingGroup.getByRole('button', { name: /TKN-882190/ });
    await expect(resultOption).toHaveCSS('text-decoration-line', 'none');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 2) throw new Error(`Live ${name} public search horizontal overflow: ${overflow}px`);
    await page.screenshot({ path: `test-results/live-search-${name}.png`, fullPage: true });
    await matchingGroup.getByRole('button', { name: /TKN-882190/ }).click();
    await expect(page).toHaveURL(/action=verify/);
    const receiptModal = page.getByRole('dialog', { name: 'Payment status & receipt' });
    await expect(receiptModal).toBeVisible();
    await expect(receiptModal.locator('.receipt-view--embedded')).toContainText('TKN-882190');
    // The approved mobile navigation stays mounted across routes; test visibility, not DOM absence.
    if (mobile) {
      await expect(page.locator('.taxpay-public-mobile-navigation .citizen-header')).toBeVisible();
      await expect(page.locator('.public-home-header')).toBeHidden();
    } else {
      await expect(page.locator('.taxpay-public-mobile-navigation .citizen-header')).toBeHidden();
      await expect(page.locator('.public-home-header')).toBeVisible();
    }
    if (page.url().includes('TKN-882190')) throw new Error('Reference leaked into live URL');
    url.searchParams.set('lang','bn');
    await page.goto(url.toString(),{waitUntil:'domcontentloaded',timeout:45000});
    const bnHero=page.getByRole('region',{name:'কর পরিশোধের সেবা ব্যানার'});
    const bnPay=bnHero.getByRole('button',{name:'আয়কর পরিশোধ করুন',exact:true});
    await expect(bnPay).toBeVisible();
    await expect(bnPay).toContainText('আয়কর পরিশোধ করুন');
    await page.evaluate(async()=>{await document.fonts.ready;});
    if(await bnPay.evaluate(el=>el.scrollWidth-el.clientWidth)>2)throw new Error('R07 Bengali hero CTA overflow');
    console.log('PASS: deployed R07 Bengali income tax hero '+name);
    await page.close();
  }
  console.log('PASS: deployed TaxPay homepage hides payment steps and FAQ, while public search, receipt, responsive bounds and navigation remain functional');
} finally {
  await browser.close();
}

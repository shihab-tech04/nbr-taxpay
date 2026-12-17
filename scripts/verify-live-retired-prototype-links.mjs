import { chromium, expect } from '@playwright/test';

const base = new URL(process.env.TAXPAY_LIVE_URL || '');
if (base.protocol !== 'https:' || base.hostname !== 'shihab-tech04.github.io' || !['/nbr-taxpay/','/nbr-taxpay'].includes(base.pathname)) {
  throw new Error('Legacy-link acceptance must target the configured live TaxPay Pages site');
}
base.pathname = '/nbr-taxpay/';
const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of [{width:320,height:720},{width:1280,height:800}]) {
    const page = await browser.newPage({ viewport });
    try {
      await page.goto(new URL('taxpayer-dashboard-preview.html', base).href, {waitUntil:'commit'});
      await expect(page).toHaveURL(url => url.origin === base.origin && url.pathname === base.pathname && url.searchParams.get('action') === 'taxpayer_home');
      await expect(page.getByRole('dialog', {name:'Log In to your Shohojkor Account'})).toBeVisible({timeout:30000});
      await expect(page.getByTestId('user1-synthetic-workspace')).toHaveCount(0);
      await expect(page.getByText('DESIGN PREVIEW', {exact:true})).toHaveCount(0);
      await page.goto(new URL('travel-tax-ui-preview.html', base).href, {waitUntil:'commit'});
      await expect(page).toHaveURL(url => url.origin === base.origin && url.pathname === base.pathname && url.searchParams.get('action') === 'travel');
      const main = page.locator('main');
      await expect(main.getByRole('heading', {name:'Travel tax',level:1})).toBeVisible({timeout:30000});
      await expect(main.locator('#travel-passport-first')).toBeVisible();
      await expect(main.getByRole('button', {name:'Continue to travel details'})).toBeDisabled();
    } finally { await page.close(); }
  }
  console.log('PASS: both legacy prototype bookmarks lead to maintained runtime routes with the existing access boundaries');
} finally { await browser.close(); }

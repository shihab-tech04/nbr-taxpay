import { expect, test } from '@playwright/test';
import { publishedBannerRows } from './mock-published-banners';

const publishedLogo = 'branding/published/sohojkor-logo-v18.jpg';
test('CMS 402 retains real published visuals and does not open a retrying WebSocket', async ({ page }) => {
  let logoReads = 0, bannerReads = 0, brandingChannelJoins = 0;
  page.on('websocket', socket => {
    socket.on('framesent', frame => {
      if (/taxpay-site-logo-public|published-taxpay-banners/.test(String(frame.payload))) brandingChannelJoins += 1;
    });
  });
  await page.route('**/rest/v1/taxpay_site_logo**', async route => {
    logoReads += 1;
    await route.fulfill({ status: 402, contentType: 'application/json',
      body: JSON.stringify({ code: 'payment_required', message: 'restricted synthetic test' }) });
  });
  await page.route('**/rest/v1/taxpay_site_banners**', async route => {
    bannerReads += 1;
    await route.fulfill({ status: 402, contentType: 'application/json',
      body: JSON.stringify({ code: 'payment_required', message: 'restricted synthetic test' }) });
  });
  await page.goto('/?action=landing');
  await expect(page.getByTestId('slider2-artwork')).toHaveCount(5);
  await expect(page.getByTestId('home2-sohojkor-logo')).toHaveAttribute('src', new RegExp(publishedLogo.replaceAll('/', '\\/')));
  await expect(page.getByTestId('home2-desktop-hero')).toHaveAttribute('data-banner-id', 'intro');
  await page.evaluate(() => { for (let i=0;i<20;i++) {
    window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online'));
  } });
  await page.waitForTimeout(250);
  expect(logoReads).toBeLessThanOrEqual(1);
  expect(bannerReads).toBeLessThanOrEqual(1);
  expect(brandingChannelJoins).toBe(0);
  await expect(page.locator('.public-hero-carousel--offline')).toHaveCount(0);
});

test('healthy CMS response replaces last verified snapshot with published edits', async ({ page }) => {
  let logoReads = 0, bannerReads = 0, brandingChannelJoins = 0;
  let publishedHeading = 'Updated by Office CMS';
  page.on('websocket', socket => {
    socket.on('framesent', frame => {
      if (/taxpay-site-logo-public|published-taxpay-banners/.test(String(frame.payload))) brandingChannelJoins += 1;
    });
  });
  await page.route('**/rest/v1/taxpay_site_logo**', async route => {
    logoReads += 1;
    await route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ image_path: 'logos/04d6e79e-ab94-4303-97b7-0faa0d945362.jpg', version: 18 }) });
  });
  await page.route('**/rest/v1/taxpay_site_banners**', async route => {
    bannerReads += 1;
    await route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify(publishedBannerRows.map((b,i) => i===0
        ? { ...b, heading_en: publishedHeading, mobile_heading_en: publishedHeading, background_color: '#F7F5E6',
            heading_color: '#65531B', body_color: '#6D5F31', outline_color: '#7A651F' }
        : b)) });
  });
  await page.goto('/?action=landing');
  await expect(page.getByRole('heading', { name: 'Updated by Office CMS' })).toBeVisible();
  await expect(page.getByTestId('slider2-artwork')).toHaveCount(5);
  await page.clock.install();
  await page.clock.fastForward(24 * 60 * 60_000);
  await page.evaluate(() => { for (let i=0;i<200;i++) { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); } });
  expect(logoReads).toBe(1);
  expect(bannerReads).toBe(1);
  expect(brandingChannelJoins).toBe(0);
  publishedHeading = 'Newly published by Office';
  await page.reload();
  await expect(page.getByRole('heading', { name: publishedHeading })).toBeVisible();
  expect(logoReads).toBe(2);
  expect(bannerReads).toBe(2);
});

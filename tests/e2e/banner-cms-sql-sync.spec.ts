import { expect, test, type Page } from '@playwright/test';
import { setWorkspaceLanguage } from './workspace-language';

// Synthetic HTTP transport: proves each SQL row owns its content and images without
// accessing or changing the hosted TaxPay CMS.
const serviceRows = [
  { id: 'intro', service_code: null },
  { id: 'return', service_code: 'TAX_WITH_RETURN' },
  { id: 'advance', service_code: 'ADVANCE_TAX' },
  { id: 'withholding', service_code: 'SOURCE_TAX_DEPOSIT' },
  { id: 'travel', service_code: 'TRAVEL_TAX' },
];
const banners = serviceRows.map(({ id, service_code }, index) => ({
  id, service_code, sort_order: index, published: true,
  heading_en: id === 'intro' ? 'Updated SQL-controlled headline' : id,
  heading_bn: id === 'intro' ? 'এসকিউএল-নিয়ন্ত্রিত শিরোনাম' : id,
  mobile_heading_en: id === 'intro' ? 'SQL mobile heading' : id,
  mobile_heading_bn: id === 'intro' ? 'মোবাইল শিরোনাম' : id,
  description_en: id === 'intro' ? 'Updated SQL-controlled description.' : 'Service metadata.',
  description_bn: id === 'intro' ? 'এসকিউএল-নিয়ন্ত্রিত বর্ণনা।' : 'সেবার বিবরণ।',
  mobile_description_en: id === 'intro' ? 'SQL mobile description.' : 'Service description.',
  mobile_description_bn: id === 'intro' ? 'মোবাইল বর্ণনা।' : 'সেবার বিবরণ।',
  action_en: id === 'intro' ? 'Start tax payment' : id === 'travel' ? 'Start travel tax' : id === 'return' ? 'Pay return tax' : id === 'advance' ? 'Pay advance tax' : 'Deposit source tax',
  action_bn: id === 'intro' ? 'কর পরিশোধ শুরু' : id === 'travel' ? 'ভ্রমণ কর শুরু' : id === 'return' ? 'রিটার্ন কর দিন' : id === 'advance' ? 'অগ্রিম কর দিন' : 'উৎস কর জমা',
  desktop_image_path: null, mobile_image_path: null,
}));

// Publication-only policy: foreground events never refresh metadata. A fresh
// visit deliberately retrieves the newly published SQL snapshot.
async function advanceBrandingRefresh(page: Page) {
  await page.reload();
}

test('SQL-backed banners preserve image order while keeping the published intro copy and two journeys fixed', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/rest/v1/taxpay_site_banners**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(banners),
  }));
  await page.goto('/?action=landing');
  const carousel = page.getByRole('region', { name: 'Tax payment service banners' });
  const mobile = (page.viewportSize()?.width ?? 1280) < 960 || info.project.name !== 'desktop-1280';
  await expect(carousel.getByRole('heading', {
    name: mobile ? 'SQL mobile heading' : 'Updated SQL-controlled headline',
  })).toBeVisible();
  await expect(carousel.getByRole('button', { name: 'Start tax payment' })).toBeVisible();
  await expect(carousel.getByRole('button', { name: 'Other Tax' })).toBeVisible();
  await carousel.focus();
  for (let i = 1; i <= 4; i++) {
    await page.keyboard.press('ArrowRight');
    await expect(carousel).toHaveAttribute('data-active-slide', String(i));
    await expect(carousel.getByTestId('slider2-artwork').nth(i)
      .locator('img')).toHaveAttribute('src', /taxpay-hero-(return|advance|withholding|travel)-v9/);
    await expect(carousel.getByRole('button', { name: 'Start tax payment' })).toBeVisible();
    await expect(carousel.getByRole('button', { name: 'Other Tax' })).toBeVisible();
    await expect(carousel.locator('.home2-slider2__actions button')).toHaveCount(2);
    await expect(carousel.locator('.public-hero-carousel__gift-link')).toHaveCount(0);
    await expect(carousel.getByRole('heading', { name: mobile ? 'SQL mobile heading' : 'Updated SQL-controlled headline' })).toBeVisible();
  }
});

test('uploaded SQL image paths override v9 defaults while mobile may use its own crop', async ({ page }) => {
  const rows = banners.map(row => row.id === 'intro'
    ? { ...row, desktop_image_path: 'banners/intro/desktop.jpg', mobile_image_path: 'banners/intro/mobile.png' }
    : row);
  await page.route('**/rest/v1/taxpay_site_banners**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(rows),
  }));
  // Keep published Storage assets genuinely loadable during the contract check.
  const onePixelPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9U33LwAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/storage/v1/object/public/taxpay-banners/**', route =>
    route.fulfill({ status: 200, contentType: 'image/png', body: onePixelPng }));
  await page.goto('/?action=landing');
  const media = page.locator('.public-hero-carousel__image-layer').first();
  await expect(media.locator('img')).toHaveAttribute('src', /taxpay-banners\/banners\/intro\/desktop\.jpg/);
  await expect(media.locator('source')).toHaveAttribute('media', '(max-width: 639px)');
  await expect(media.locator('source')).toHaveAttribute('srcset', /taxpay-banners\/banners\/intro\/mobile\.png/);
});

test('CMS outage never resurrects unpublished bundled artwork and payment actions remain accessible', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let cmsAvailable = false;
  await page.route('**/rest/v1/taxpay_site_banners**', route =>
    cmsAvailable
      ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(banners) })
      : route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"temporarily unavailable"}' }),
  );
  await page.goto('/?action=landing');
  const fallback = page.getByRole('region', { name: 'Tax payment service banners' });
  // Last independently verified published artwork remains visible while an
  // API outage is in progress; it is not a newly invented CMS publication.
  await expect(fallback.getByTestId('slider2-artwork')).toHaveCount(5);
  await expect(page.locator('.public-hero-carousel__image-layer')).toHaveCount(5);
  await expect(fallback.locator('[data-banner-service="intro"] img'))
    .toHaveAttribute('src', /branding\/published\/banner-intro\.jpg/);
  await expect(fallback.getByRole('button', { name: 'Pay income tax' })).toBeVisible();
  await expect(fallback.getByRole('button', { name: 'Other Tax' })).toBeVisible();

  cmsAvailable = true;
  await advanceBrandingRefresh(page);
  const carousel = page.getByRole('region', { name: 'Tax payment service banners' });
  await expect(carousel.locator('.public-hero-carousel__image-layer')).toHaveCount(5);
  const expectedHeading = (page.viewportSize()?.width ?? 1280) < 960
    ? 'SQL mobile heading' : 'Updated SQL-controlled headline';
  await expect(carousel.getByRole('heading', { name: expectedHeading })).toBeVisible();
});

test('custom CMS button labels appear visually in compact English and Bangla layouts', async ({ page }) => {
  await page.route('**/rest/v1/taxpay_site_banners**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(banners) }));
  await page.goto('/?action=landing');
  const hero = page.getByTestId('home2-desktop-hero');
  await expect(hero.getByTestId('home2-other')).toHaveText('Other Tax');
  await expect(hero.getByTestId('home2-pay')).toHaveText('Start tax payment');
  await setWorkspaceLanguage(page, 'bn');
  await expect(hero.getByTestId('home2-other')).toHaveText('অন্যান্য কর');
  await expect(hero.getByTestId('home2-pay')).toHaveText('কর পরিশোধ শুরু');
});

test('broken published desktop and mobile images recover to approved category artwork', async ({ page }) => {
  const rows = banners.map(row => row.id === 'intro' ? {
    ...row, desktop_image_path: 'banners/intro/broken.jpg',
    mobile_image_path: 'banners/intro/broken-mobile.png',
  } : row);
  await page.route('**/rest/v1/taxpay_site_banners**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) }));
  await page.route('**/storage/v1/object/public/taxpay-banners/**', route =>
    route.fulfill({ status: 404, body: 'missing' }));
  await page.goto('/?action=landing');
  const media = page.locator('.public-hero-carousel__image-layer').first();
  await expect(media.locator('img')).toHaveAttribute('src', /branding\/published\/banner-intro\.jpg/);
  await expect(media.locator('source')).toHaveCount(0);
  await expect(media.locator('img')).toBeVisible();
  const healthy = await media.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth > 0);
  expect(healthy).toBe(true);
});


test('a newly published image replaces an earlier broken CMS image on a fresh visit', async ({ page }) => {
  // Keep the inspected intro slide active while virtual time advances for the
  // CMS refresh; carousel autoplay is independently covered by UX tests.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  let currentImage = 'banners/intro/old-broken.jpg';
  let onOldImageRequest: () => void = () => {};
  let releaseOldImageFailure: () => void = () => {};
  const oldImageRequested = new Promise<void>(resolve => { onOldImageRequest = resolve; });
  const allowOldImageFailure = new Promise<void>(resolve => { releaseOldImageFailure = resolve; });
  await page.route('**/rest/v1/taxpay_site_logo**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({
      id: 'primary', image_path: 'logos/04d6e79e-ab94-4303-97b7-0faa0d945362.jpg', version: 18,
    }),
  }));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9U33LwAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/rest/v1/taxpay_site_banners**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(
      banners.map(row => row.id === 'intro' ? { ...row, desktop_image_path: currentImage } : row),
    ) }));
  await page.route('**/storage/v1/object/public/taxpay-banners/**', async route => {
    if (route.request().url().includes('old-broken.jpg')) {
      onOldImageRequest();
      await allowOldImageFailure;
      await route.fulfill({ status: 404, body: 'missing' });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'image/png', body: png });
  });
  await page.goto('/?action=landing', { waitUntil: 'domcontentloaded' });
  const image = page.locator('.public-hero-carousel__image-layer').first().locator('img');
  await oldImageRequested;
  await expect(image).toHaveAttribute('src', /taxpay-banners\/banners\/intro\/old-broken\.jpg/);
  currentImage = 'banners/intro/new-good.jpg';
  releaseOldImageFailure();
  await advanceBrandingRefresh(page);
  await expect(image).toHaveAttribute('src', /taxpay-banners\/banners\/intro\/new-good\.jpg/);
  await expect.poll(() => image.evaluate(element =>
    (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test('a temporary Storage outage retains fallback until deliberate reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let storageAvailable = false;
  let imageRequests = 0;
  let metadataRequests = 0;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9U33LwAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/rest/v1/taxpay_site_banners**', route => {
    metadataRequests++;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(
      banners.map(row => row.id === 'intro'
        ? { ...row, desktop_image_path: 'banners/intro/temporary-outage.png' } : row),
    ) });
  });
  await page.route('**/storage/v1/object/public/taxpay-banners/**', route => {
    if (route.request().url().endsWith('/temporary-outage.png')) imageRequests++;
    return storageAvailable
      ? route.fulfill({ status: 200, contentType: 'image/png', body: png })
      : route.fulfill({ status: 503, body: 'temporarily unavailable' });
  });
  // The initial verified bundled snapshot already uses the fallback filename.
  // Require the actual remote request to fail before accepting that same URL
  // as recovery evidence. Otherwise a fast fallback assertion can turn Storage
  // back on before the asynchronous CMS publication has loaded.
  const failedImage = page.waitForResponse(response =>
    response.url().endsWith('/temporary-outage.png') && response.status() === 503);
  await page.goto('/?action=landing');
  await failedImage;
  const image = page.locator('.public-hero-carousel__image-layer').first().locator('img');
  await expect(image).toHaveAttribute('src', /branding\/published\/banner-intro\.jpg/);
  await expect.poll(() => image.evaluate(element =>
    (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(imageRequests).toBe(1);
  expect(metadataRequests).toBe(1);
  storageAvailable = true;
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(image).toHaveAttribute('src', /branding\/published\/banner-intro\.jpg/);
  expect(imageRequests).toBe(1);
  expect(metadataRequests).toBe(1);
  const recoveredImage = page.waitForResponse(response =>
    response.url().endsWith('/temporary-outage.png') && response.status() === 200);
  await page.reload();
  await recoveredImage;
  await expect(image).toHaveAttribute('src', /taxpay-banners\/banners\/intro\/temporary-outage\.png/);
  await expect.poll(() => image.evaluate(element =>
    (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(imageRequests).toBe(2);
  expect(metadataRequests).toBe(2);
});

test('reordering published CMS banners retains the selected service, fixed copy and image palette (EN/BN)', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const palette = {
    background_color: '#EFF7F4', heading_color: '#185A43',
    body_color: '#245B4B', outline_color: '#24664E',
  };
  let rows = banners.map(row => row.id === 'advance' ? {...row, ...palette} : row);
  await page.route('**/rest/v1/taxpay_site_banners**', route =>
    route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(rows)}));
  await page.goto('/?action=landing&lang=en');
  const carousel = page.getByRole('region', {name: 'Tax payment service banners'});
  await expect(carousel.getByTestId('slider2-artwork')).toHaveCount(5);
  await carousel.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(carousel).toHaveAttribute('data-active-slide', '2');
  await expect(carousel).toHaveAttribute('data-payment-service', 'ADVANCE_TAX');

  // An already-open document retains its current service; the fresh visit
  // consumes the new ordering and still identifies the service by its record.
  rows = [rows[0], rows[3], rows[4], rows[1], rows[2]];
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(carousel).toHaveAttribute('data-payment-service', 'ADVANCE_TAX');
  await expect(carousel).toHaveAttribute('data-active-slide', '2');
  await advanceBrandingRefresh(page);
  await expect(carousel.getByTestId('slider2-artwork').nth(4)).toHaveAttribute('data-banner-service', 'advance');
  await carousel.focus();
  for (let i=0;i<4;i++) await page.keyboard.press('ArrowRight');
  await expect(carousel).toHaveAttribute('data-active-slide', '4');
  await expect(carousel).toHaveAttribute('data-payment-service', 'ADVANCE_TAX');
  const retained = carousel.locator('[data-testid="slider2-artwork"][data-active="true"]');
  await expect(retained).toHaveCSS('background-color', 'rgb(239, 247, 244)');
  await expect(carousel).toHaveCSS('background-color', 'rgb(239, 247, 244)');
  await expect(carousel.locator('#public-home-title')).toHaveCSS('color', 'rgb(24, 90, 67)');
  await expect(carousel.getByRole('button', {name: 'Start tax payment'})).toBeVisible();
  await expect(carousel.getByRole('button', {name: 'Other Tax'})).toBeVisible();
  await expect(carousel.getByRole('heading', {
    name: page.viewportSize()!.width < 960 ? 'SQL mobile heading' : 'Updated SQL-controlled headline',
  })).toBeVisible();

  await setWorkspaceLanguage(page, 'bn');
  // The carousel's accessible region name is intentionally localized on switch.
  // Re-resolve the same element by its Bengali name; retain service, identity,
  // action, and palette assertions instead of hiding a genuine regression.
  const bengaliCarousel = page.getByRole('region', {name: 'কর পরিশোধের সেবা ব্যানার'});
  await expect(bengaliCarousel).toHaveAttribute('data-payment-service', 'ADVANCE_TAX');
  await expect(bengaliCarousel).toHaveAttribute('data-active-slide', '4');
  const retainedBn = bengaliCarousel.locator('[data-testid="slider2-artwork"][data-active="true"]');
  await expect(retainedBn).toHaveAttribute('data-banner-service', 'advance');
  await expect(retainedBn).toHaveCSS('background-color', 'rgb(239, 247, 244)');
  await expect(bengaliCarousel).toHaveCSS('background-color', 'rgb(239, 247, 244)');
  await expect(bengaliCarousel.locator('#public-home-title')).toHaveCSS('color', 'rgb(24, 90, 67)');
  await expect(bengaliCarousel.getByRole('button', {name: 'কর পরিশোধ শুরু'})).toBeVisible();
  await expect(bengaliCarousel.getByRole('button', {name: 'অন্যান্য কর'})).toBeVisible();
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
});

test('unpublishing the active banner preserves available payment actions and avoids ghost slides', async ({page}) => {
  await page.clock.install();
  await page.emulateMedia({reducedMotion: 'reduce'});
  let rows = banners;
  await page.route('**/rest/v1/taxpay_site_banners**', route =>
    route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(rows)}));
  await page.goto('/?action=landing&lang=en');
  const carousel = page.getByRole('region', {name: 'Tax payment service banners'});
  await carousel.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(carousel).toHaveAttribute('data-payment-service', 'TRAVEL_TAX');
  rows = banners.filter(row => row.id !== 'travel');
  await advanceBrandingRefresh(page);
  await expect(carousel.getByTestId('slider2-artwork')).toHaveCount(4);
  await carousel.focus();
  for (let i=0;i<3;i++) await page.keyboard.press('ArrowRight');
  await expect(carousel).toHaveAttribute('data-active-slide', '3');
  await expect(carousel.getByRole('button', {name: 'Start tax payment'})).toBeVisible();
  // The unpublished Travel Tax row cannot supply its custom label; the
  // approved fallback still exposes the separate Travel Tax action.
  await expect(carousel.getByRole('button', {name: 'Other Tax'})).toBeVisible();
  await expect(carousel.locator('[data-banner-service="travel"]')).toHaveCount(0);
});

test('published Sohojkor logo updates on version change without a 30-second polling loop', async ({page}) => {
  await page.clock.install();
  await page.emulateMedia({reducedMotion: 'reduce'});
  let version = 18;
  let logoReads = 0;
  await page.route('**/rest/v1/taxpay_site_logo**', route => {
    logoReads++;
    return route.fulfill({status: 200, contentType: 'application/json',
      body: JSON.stringify({id:'primary',image_path:'logos/approved-wordmark.svg',version})});
  });
  await page.route('**/rest/v1/taxpay_site_banners**', route =>
    route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(banners)}));
  await page.route('**/storage/v1/object/public/taxpay-branding/**', route =>
    route.fulfill({status: 200, contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="36"><rect width="120" height="36" fill="#ffffff"/></svg>'}));
  await page.goto('/?action=landing&lang=en');
  const logos = page.locator('img[src*="taxpay-branding"]');
  await expect(logos.first()).toHaveAttribute('src', /approved-wordmark\.svg\?v=18/);
  const initialReads = logoReads;
  expect(initialReads).toBeGreaterThanOrEqual(1);

  await page.clock.fastForward(31_000);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(logoReads).toBe(initialReads);

  // A higher CMS version at the SAME asset path must invalidate the old image,
  // without touching approved sizing, the public buttons, or navigation.
  version = 19;
  await advanceBrandingRefresh(page);
  await expect(logos.first()).toHaveAttribute('src', /approved-wordmark\.svg\?v=19/);
  expect(logoReads).toBe(initialReads + 1);
  await expect(page.locator('[data-benefit]')).toHaveCount(7);
  await expect(page.getByTestId('slider2-artwork')).toHaveCount(5);
});

test('temporarily missing published logo recovers at the same version on deliberate reload',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  let storageAvailable=false;
  await page.route('**/rest/v1/taxpay_site_logo**',route=>
    route.fulfill({status:200,contentType:'application/json',
      body:JSON.stringify({id:'primary',image_path:'logos/recoverable.svg',version:18})}));
  await page.route('**/rest/v1/taxpay_site_banners**',route=>
    route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(banners)}));
  await page.route('**/storage/v1/object/public/taxpay-branding/**',route=>
    storageAvailable
      ? route.fulfill({status:200,contentType:'image/svg+xml',
          body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="36"><rect width="120" height="36" fill="#ffffff"/></svg>'})
      : route.fulfill({status:503,body:'Storage temporarily unavailable'}));
  await page.goto('/?action=landing&lang=en');
  const logo=page.getByTestId('home2-sohojkor-logo');
  // Vite inlines the bundled fallback SVG as a data URI in the actual browser.
  // Validate that a real, usable fallback is rendered, not an outdated filename.
  await expect(logo).toHaveAttribute('src', /branding\/published\/sohojkor-logo-v18\.jpg/);
  await expect.poll(() => logo.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  storageAvailable=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(logo).toHaveAttribute('src', /branding\/published\/sohojkor-logo-v18\.jpg/);
  await page.reload();
  await expect(logo).toHaveAttribute('src',/taxpay-branding\/logos\/recoverable\.svg\?v=18/);
  await expect.poll(()=>logo.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('[data-benefit]')).toHaveCount(7);
});

test('public Help uses exact maintained FAQ/guide steps, avoids one-letter false matches and keeps selected EN/BN guide topic',async({page})=>{
  await page.route('**/rest/v1/taxpay_site_banners**',route=>
    route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(banners)}));
  const openHelpChat = async () => {
    const cardChat = page.getByTestId('home2-card-chat-action');
    if (await cardChat.isVisible()) {
      await cardChat.click();
    } else {
      await page.getByTestId('home2-help-trigger').click();
      await page.getByTestId('home2-chat-action').click();
    }
  };
  await page.goto('/?action=landing&lang=en');
  await openHelpChat();
  const helpPanel=page.locator('#public-help-panel');
  const messages=helpPanel.locator('.public-help-message--assistant');
  await expect(helpPanel.getByRole('button',{name:'Payment status',exact:true})).toBeVisible();
  await page.getByLabel('Your question').fill('a');
  await page.getByRole('button',{name:'Send'}).click();
  await expect(messages.last()).toContainText('Ask about payment, receipts or travel tax');

  await page.getByLabel('Your question').fill('Find and add passengers');
  await page.getByRole('button',{name:'Send'}).click();
  await expect(messages.last()).toContainText('passport');
  await helpPanel.getByRole('button',{name:'Payment status',exact:true}).click();
  const guide=helpPanel.getByRole('link',{name:'Open user guide'});
  await expect(guide).toHaveAttribute('href',/action=user_guide&lang=en&category=status/);
  await guide.click();
  await expect(page).toHaveURL(/action=user_guide.+category=status/);
  await expect(page.getByRole('navigation',{name:'Guide topics'})
    .getByRole('button',{name:'Payment status'})).toHaveAttribute('aria-current','true');

  await page.goto('/?action=landing&lang=bn');
  await openHelpChat();
  await expect(helpPanel.getByRole('button',{name:'পেমেন্টের অবস্থা',exact:true})).toBeVisible();
  await page.getByLabel('আপনার প্রশ্ন').fill('যাত্রী খুঁজে যোগ করুন');
  await page.getByRole('button',{name:'পাঠান'}).click();
  await expect(messages.last()).toContainText('নমুনা');
  await helpPanel.getByRole('button',{name:'পেমেন্টের অবস্থা',exact:true}).click();
  const banglaGuide=helpPanel.getByRole('link',{name:'ব্যবহার নির্দেশিকা'});
  await expect(banglaGuide).toHaveAttribute('href',/action=user_guide&lang=bn&category=status/);
  await banglaGuide.click();
  await expect(page.getByRole('navigation',{name:'বিষয় নির্বাচন'})
    .getByRole('button',{name:'পেমেন্টের অবস্থা'})).toHaveAttribute('aria-current','true');
  expect(await page.evaluate(()=>
    document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
});

test('Slider 2 shares published CMS images, ordering, dynamic colors and fixed bilingual payment actions', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const palette = { background_color:'#E7F4ED', heading_color:'#184F37', body_color:'#295E47', outline_color:'#28654B' };
  const introPalette = { background_color:'#F8F7EB', heading_color:'#3D451B', body_color:'#38401B', outline_color:'#3D451B' };
  let rows = banners.map((row,i)=> i===1 ? {...row,...palette} : i===0
    ? {...row,...introPalette,desktop_image_path:'banners/intro/slider2-desktop.png',mobile_image_path:'banners/intro/slider2-mobile.png'} : row);
  await page.route('**/rest/v1/taxpay_site_banners**',route=>route.fulfill({
    status:200,contentType:'application/json',body:JSON.stringify(rows),
  }));
  const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9U33LwAAAABJRU5ErkJggg==','base64');
  await page.route('**/storage/v1/object/public/taxpay-banners/**',route=>route.fulfill({status:200,contentType:'image/png',body:pixel}));
  await page.goto('/?action=home-2&lang=en');
  const slider=page.getByTestId('slider2');
  const frame=slider.getByRole('region');
  const layers=slider.getByTestId('slider2-artwork');
  const desktop=(page.viewportSize()?.width ?? 1280)>=960;
  const heading=desktop?'Updated SQL-controlled headline':'SQL mobile heading';
  await expect(frame.getByRole('heading',{name:heading})).toBeVisible();
  await expect(layers).toHaveCount(5);
  await expect(frame).toHaveAttribute('data-banner-id','intro');
  await expect(frame).toHaveCSS('background-color','rgb(248, 247, 235)');
  await expect(layers.first().locator('img')).toHaveAttribute('src',/slider2-desktop.png/);
  await expect(layers.first().locator('source')).toHaveAttribute('srcset',/slider2-mobile.png/);
  // Desktop, tablet and mobile full-width artwork all use cover fit without CSS distortion.
  await expect(layers.first().locator('img')).toHaveCSS('object-fit','cover');
  const pay=frame.getByTestId('home2-pay'),other=frame.getByTestId('home2-other');
  await expect(frame.getByTestId('home2-other')).toHaveCount(1);
  await expect(frame.getByTestId('home2-other')).toBeVisible();
  await expect(pay).toHaveText('Start tax payment');
  await expect(other).toHaveText('Other Tax');
  await page.evaluate(async()=>{await document.fonts.ready;});
  const before=await pay.boundingBox();
  const otherBefore=await other.boundingBox();
  expect(otherBefore!.x).toBeGreaterThanOrEqual(before!.x+before!.width-1);
  expect(Math.abs(otherBefore!.y-before!.y)).toBeLessThanOrEqual(2);
  // Mobile intentionally hides the desktop navigation controls. Exercise a real
  // Chromium touch gesture on the carousel instead of clicking a hidden button.
  const swipeNext = async () => {
    await frame.scrollIntoViewIfNeeded();
    const box = await frame.boundingBox();
    expect(box).not.toBeNull();
    const y = Math.round(box!.y + Math.min(24, box!.height / 4));
    const start = Math.round(box!.x + box!.width * .8);
    const end = Math.round(box!.x + box!.width * .2);
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:start,y}]});
      await cdp.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:Math.round((start+end)/2),y}]});
      await cdp.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:end,y}]});
      await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
    } finally {
      await cdp.detach();
    }
  };
  await expect(slider.locator('.home2-slider2__dots')).toHaveCount(0);
  await expect(slider.locator('.home2-slider2__controls')).toBeHidden();
  if (desktop) {
    await slider.hover();
    await expect(slider.locator('.home2-slider2__controls')).toBeVisible();
    await slider.getByRole('button',{name:'Next slide'}).click();
  } else {
    await swipeNext();
  }
  await expect(frame).toHaveAttribute('data-banner-id','return');
  await expect(frame).toHaveCSS('background-color','rgb(231, 244, 237)');
  await expect(frame.getByRole('heading')).toHaveCSS('color','rgb(24, 79, 55)');
  await expect(frame.locator('p')).toHaveCSS('color','rgb(41, 94, 71)');
  await expect(other).toBeVisible();
  await expect(frame.getByTestId('home2-other')).toHaveCount(1);
  await expect(frame.getByTestId('home2-other')).toBeVisible();
  await expect(frame.getByRole('heading',{name:heading})).toBeVisible();
  await expect(pay).toHaveText('Start tax payment');
  await expect(other).toHaveText('Other Tax');
  const after=await pay.boundingBox();
  expect(after?.x).toBeCloseTo(before!.x,0); expect(after?.y).toBeCloseTo(before!.y,0);
  const otherAfter=await other.boundingBox();
  expect(otherAfter?.x).toBeCloseTo(otherBefore!.x,0); expect(otherAfter?.y).toBeCloseTo(otherBefore!.y,0);
  await frame.focus(); await page.keyboard.press('ArrowRight');
  await expect(frame).toHaveAttribute('data-banner-id','advance');
  if (desktop) {
    await slider.hover();
    await slider.getByRole('button',{name:'Next slide'}).click();
    await expect(frame).toHaveAttribute('data-banner-id','withholding');
    await slider.getByRole('button',{name:'Next slide'}).click();
  } else {
    await swipeNext();
    await expect(frame).toHaveAttribute('data-banner-id','withholding');
    await swipeNext();
  }
  await expect(frame).toHaveAttribute('data-banner-id','travel');
  // Publish list is authoritative. Reordering retains the active record;
  // removing all rows does not resurrect unpublished banners.
  rows=[rows[4],rows[0]].map((row,sort_order)=>({...row,sort_order}));
  await advanceBrandingRefresh(page);
  await expect(layers).toHaveCount(2);
  await expect(frame).toHaveAttribute('data-banner-id','travel');
  await expect(frame).toHaveAttribute('data-active-slide','0');
  await expect(frame.getByRole('heading',{name:heading})).toBeVisible();
  await setWorkspaceLanguage(page,'bn');
  await expect(frame.getByRole('heading',{name:desktop?'এসকিউএল-নিয়ন্ত্রিত শিরোনাম':'মোবাইল শিরোনাম'})).toBeVisible();
  await expect(pay).toHaveText('কর পরিশোধ শুরু');
  await expect(other).toHaveText('অন্যান্য কর');
  rows=[];
  await advanceBrandingRefresh(page);
  await expect(layers).toHaveCount(0);
  await expect(frame).toHaveAttribute('data-banner-count','0');
  await expect(pay).toBeVisible(); await expect(other).toBeVisible();
  await expect(slider.getByRole('group',{name:'ব্যানার পরিবর্তন করুন'})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
});
test('Slider 2 uses shared image fallback, autoplay and reduced-motion controls', async ({page})=>{
  await page.clock.install();
  const rows=banners.map((row,i)=>i===0?{...row,desktop_image_path:'banners/intro/missing.png',mobile_image_path:'banners/intro/missing-mobile.png'}:row);
  await page.route('**/rest/v1/taxpay_site_banners**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(rows)}));
  await page.route('**/storage/v1/object/public/taxpay-banners/**',route=>route.fulfill({status:404,body:'missing'}));
  await page.goto('/?action=home-2&lang=en');
  const slider=page.getByTestId('slider2'),frame=slider.getByRole('region');
  await expect(frame).toHaveAttribute('data-banner-id','intro');
  await expect(slider.getByTestId('slider2-artwork').first().locator('img')).toHaveAttribute('src',/branding\/published\/banner-intro.jpg/);
  await expect(slider.getByTestId('slider2-artwork').first().locator('source')).toHaveCount(0);
  await page.mouse.move(0,0);
  await page.clock.fastForward(8100);
  await expect(frame).toHaveAttribute('data-active-slide','1');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.fastForward(16000);
  await expect(frame).toHaveAttribute('data-active-slide','1');
  await frame.focus();await page.keyboard.press('ArrowLeft');
  await expect(frame).toHaveAttribute('data-active-slide','0');
  await expect(frame.getByTestId('home2-pay')).toBeVisible();
  await expect(frame.getByTestId('home2-other')).toHaveCount(1);
  await expect(frame.getByTestId('home2-other')).toBeVisible();
  await expect(page.getByTestId('home2-other')).toBeVisible();
});

// The existing payment dialog's open state must also suspend Slider 2.
test('Slider 2 pauses during the existing Other Tax modal', async ({page})=>{
  await page.clock.install();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/rest/v1/taxpay_site_banners**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(banners)}));
  await page.goto('/?action=home-2&lang=en');
  const frame=page.getByTestId('slider2').getByRole('region',{includeHidden:true});
  await expect(frame.getByTestId('home2-pay')).toHaveText('Start tax payment');
  await expect(frame).toHaveAttribute('data-paused','false');
  await page.getByTestId('home2-other').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByTestId('slider2').getByRole('region')).toHaveCount(0);
  await expect(frame).toHaveAttribute('data-paused','true');
  const index=await frame.getAttribute('data-active-slide');
  await page.clock.fastForward(17000);
  await expect(frame).toHaveAttribute('data-active-slide',index!);
});

test('R07 legacy intro CMS and empty publication keep the approved bilingual income tax CTA and chooser', async ({page})=>{
  await page.clock.install();
  await page.emulateMedia({reducedMotion:'reduce'});
  let rows=banners.map(row=>row.id==='intro'?{...row,action_en:'Pay Tax',action_bn:'কর পরিশোধ'}:row);
  await page.route('**/rest/v1/taxpay_site_banners**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(rows)}));
  for(const action of ['landing','home-2']){
    rows=banners.map(row=>row.id==='intro'?{...row,action_en:'Pay Tax',action_bn:'কর পরিশোধ'}:row);
    await page.goto('/?action='+action+'&lang=en');
    const frame=page.getByRole('region',{name:'Tax payment service banners'});
    const primary=frame.getByRole('button',{name:'Pay income tax',exact:true});
    await expect(primary).toBeVisible();
    await expect(primary).toContainText('Pay income tax');
    if(action==='home-2') {
      await expect(frame.getByRole('button',{name:'Other Tax',exact:true})).toHaveCount(1);
      await expect(frame.getByRole('button',{name:'Other Tax',exact:true})).toBeVisible();
      await expect(page.getByTestId('home2-other')).toHaveText('Other Tax');
      await expect(page.getByTestId('home2-other')).toBeVisible();
    } else {
      await expect(frame.getByRole('button',{name:'Other Tax',exact:true})).toBeVisible();
    }
    await primary.click();
    const chooser=page.getByRole('dialog',{name:'Pay Tax'});
    await expect(chooser).toBeVisible();
    await chooser.getByRole('button',{name:'Close payment services'}).click();
    await setWorkspaceLanguage(page,'bn');
    const bnFrame=page.getByRole('region',{name:'কর পরিশোধের সেবা ব্যানার'});
    const bnPay=bnFrame.getByRole('button',{name:'আয়কর পরিশোধ করুন',exact:true});
    await expect(bnPay).toBeVisible();
    await expect(bnPay).toContainText('আয়কর পরিশোধ করুন');
    if(action==='home-2') {
      await expect(bnFrame.getByRole('button',{name:'অন্যান্য কর',exact:true})).toHaveCount(1);
      await expect(bnFrame.getByRole('button',{name:'অন্যান্য কর',exact:true})).toBeVisible();
      await expect(page.getByTestId('home2-other')).toHaveText('অন্যান্য কর');
      await expect(page.getByTestId('home2-other')).toBeVisible();
    } else {
      await expect(bnFrame.getByRole('button',{name:'অন্যান্য কর',exact:true})).toBeVisible();
    }
    await page.evaluate(async()=>{await document.fonts.ready;});
    expect(await bnPay.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    if(action==='home-2') {
      const bnOther=bnFrame.getByTestId('home2-other');
      expect(await bnOther.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      const primaryBounds=(await bnPay.boundingBox())!,otherBounds=(await bnOther.boundingBox())!;
      expect(otherBounds.x).toBeGreaterThanOrEqual(primaryBounds.x+primaryBounds.width-1);
      expect(Math.abs(otherBounds.y-primaryBounds.y)).toBeLessThanOrEqual(2);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    rows=[];
    await advanceBrandingRefresh(page);
    await expect(bnPay).toBeVisible();
    await expect(bnPay).toContainText('আয়কর পরিশোধ করুন');
    await expect(bnFrame.getByRole('button',{name:'অন্যান্য কর',exact:true})).toBeVisible();
    await setWorkspaceLanguage(page,'en');
    await expect(primary).toBeVisible();
    await expect(primary).toContainText('Pay income tax');
    await expect(frame.getByRole('button',{name:'Other Tax',exact:true})).toBeVisible();
  }
});

 test('Home 2 retires legacy hero titles in both languages without changing original CMS behavior', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const rows=banners.map(row=>row.id==='intro'?{...row,heading_en:'Tax payments, without the confusion',mobile_heading_en:'Pay tax with confidence',heading_bn:'কর পরিশোধে আর বিভ্রান্তি নয়।',mobile_heading_bn:'কর পরিশোধ সহজ করুন'}:row);
  await page.route('**/rest/v1/taxpay_site_banners**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(rows)}));
  for(const lang of ['en','bn']){
    await page.goto('/?action=home-2&lang='+lang);
    const frame=page.getByTestId('slider2').getByRole('region');
    await expect(frame.getByRole('heading',{name:lang==='en'?'Pay and Manage Your Taxes Digitally':'ডিজিটালভাবে কর পরিশোধ ও পরিচালনা করুন',exact:true})).toBeVisible();
    await expect(frame.getByTestId('home2-other')).toHaveCount(1);
  await expect(frame.getByTestId('home2-other')).toBeVisible();
    await expect(page.getByTestId('home2-other')).toBeVisible();
  }
 });

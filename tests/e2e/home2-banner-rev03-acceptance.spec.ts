import { expect, test } from '@playwright/test';
import { mockPublishedBannerCms, publishedBannerRows } from './mock-published-banners';

const MOBILE_WIDTHS = [320, 360, 375, 390, 414, 430] as const;
const TABLET_WIDTHS = [640, 768, 820, 959] as const;
const DESKTOP_WIDTHS = [960, 1024, 1280, 1440, 1600, 1920] as const;

test.beforeEach(async ({ page }) => {
  await mockPublishedBannerCms(page);
});

test('H01–H13, H18, H22, H25, H30: full responsive viewport matrix across EN and BN', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs complete 16-viewport EN/BN matrix once');
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const allWidths = [...MOBILE_WIDTHS, ...TABLET_WIDTHS, ...DESKTOP_WIDTHS];
  for (const lang of ['en', 'bn'] as const) {
    for (const width of allWidths) {
      const height = width < 640 ? 844 : 900;
      await page.setViewportSize({ width, height });
      await page.goto('/?action=home-2&lang=' + lang);
      await page.evaluate(() => document.fonts.ready);

      const slider = page.getByTestId('slider2');
      const frame = slider.getByTestId('home2-desktop-hero');
      await expect(frame).toBeVisible();
      await expect(slider.locator('.home2-slider2__dots')).toHaveCount(0);
      await expect(slider.locator('.home2-slider2__controls')).toBeHidden();

      const metrics = await slider.evaluate((root) => {
        const frameEl = root.querySelector<HTMLElement>('.home2-slider2__frame')!;
        const copyEl = root.querySelector<HTMLElement>('.home2-slider2__copy')!;
        const headingEl = root.querySelector<HTMLElement>('h1')!;
        const descEl = root.querySelector<HTMLElement>('.home2-slider2__copy p')!;
        const actionsEl = root.querySelector<HTMLElement>('.home2-slider2__actions')!;
        const payEl = root.querySelector<HTMLButtonElement>('[data-testid="home2-pay"]')!;
        const otherEl = root.querySelector<HTMLButtonElement>('[data-testid="home2-other"]')!;
        const layerEl = root.querySelector<HTMLElement>('.home2-slider2__layer[data-active="true"]')!;
        const picEl = layerEl.querySelector<HTMLElement>(':scope > picture')!;
        const imgEl = picEl.querySelector<HTMLImageElement>('img')!;

        const frameRect = frameEl.getBoundingClientRect();
        const copyRect = copyEl.getBoundingClientRect();
        const headingRect = headingEl.getBoundingClientRect();
        const descRect = descEl.getBoundingClientRect();
        const actionsRect = actionsEl.getBoundingClientRect();
        const payRect = payEl.getBoundingClientRect();
        const otherRect = otherEl.getBoundingClientRect();
        const picRect = picEl.getBoundingClientRect();

        const frameCs = getComputedStyle(frameEl);
        const headingCs = getComputedStyle(headingEl);
        const descCs = getComputedStyle(descEl);
        const payCs = getComputedStyle(payEl);
        const imgCs = getComputedStyle(imgEl);
        const picCs = getComputedStyle(picEl);
        const afterCs = getComputedStyle(layerEl, '::after');

        const rightCol = frameEl.closest('section')?.parentElement?.parentElement?.querySelector<HTMLElement>('.home2-v2-type');
        const rightColRect = rightCol ? rightCol.getBoundingClientRect() : null;

        return {
          frameWidth: Math.round(frameRect.width),
          frameHeight: Math.round(frameRect.height),
          copyWidthRatio: copyRect.width / frameRect.width,
          borderRadius: frameCs.borderRadius,
          borderTopWidth: frameCs.borderTopWidth,
          headingSize: parseFloat(headingCs.fontSize),
          headingWeight: Number(headingCs.fontWeight),
          descSize: parseFloat(descCs.fontSize),
          payBg: payCs.backgroundColor,
          payHeight: Math.round(payRect.height),
          otherHeight: Math.round(otherRect.height),
          payInside: payRect.left >= frameRect.left - 1 && payRect.right <= frameRect.right + 1 && payRect.bottom <= frameRect.bottom + 2,
          otherInside: otherRect.left >= frameRect.left - 1 && otherRect.right <= frameRect.right + 1 && otherRect.bottom <= frameRect.bottom + 2,
          sameRowButtons: Math.abs(payRect.top - otherRect.top) <= 2,
          picFullWidth: picRect.width >= frameRect.width - 4,
          objectFit: imgCs.objectFit,
          transform: imgCs.transform,
          maskImage: picCs.maskImage || (picCs as CSSStyleDeclaration & { webkitMaskImage?: string }).webkitMaskImage || 'none',
          afterBg: afterCs.backgroundImage,
          headingAboveDesc: headingRect.bottom <= descRect.top + 2,
          descAboveActions: descRect.bottom <= actionsRect.top + 2,
          rightColDiff: rightColRect ? Math.abs(frameRect.height - rightColRect.height) : 0,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });

      const ctx = `${width}px/${lang}`;
      expect(metrics.overflow, `H09 no horizontal overflow (${ctx})`).toBeLessThanOrEqual(2);
      expect(metrics.borderRadius, `20px radius (${ctx})`).toBe('20px');
      expect(metrics.borderTopWidth, `1px border (${ctx})`).toBe('1px');
      expect(metrics.headingWeight, `700 heading weight (${ctx})`).toBe(700);
      expect(metrics.descSize, `14px description (${ctx})`).toBe(14);
      expect(metrics.payBg, `H25 fixed primary blue (${ctx})`).toBe('rgb(47, 85, 164)');
      expect(metrics.payHeight, `>=44px Pay button (${ctx})`).toBeGreaterThanOrEqual(44);
      expect(metrics.otherHeight, `>=44px Other button (${ctx})`).toBeGreaterThanOrEqual(44);
      expect(metrics.payInside, `Pay inside frame (${ctx})`).toBe(true);
      expect(metrics.otherInside, `Other inside frame (${ctx})`).toBe(true);
      expect(metrics.headingAboveDesc, `H10 heading above desc (${ctx})`).toBe(true);
      expect(metrics.descAboveActions, `H10 desc above actions (${ctx})`).toBe(true);
      expect(metrics.objectFit, `H11 artwork cover (${ctx})`).toBe('cover');
      expect(metrics.transform, `H11 no CSS transform distortion (${ctx})`).toBe('none');
      expect(metrics.maskImage, `H13 single gradient without double mask (${ctx})`).toBe('none');
      expect(metrics.afterBg, `H13 gradient present (${ctx})`).toContain('linear-gradient');
      expect(metrics.picFullWidth, `H07/H12 full-width artwork (${ctx})`).toBe(true);

      if (width >= 960) {
        expect(metrics.frameHeight, `H04 desktop compact min height (${ctx})`).toBeGreaterThanOrEqual(315);
        expect(metrics.frameHeight, `H04 desktop compact max height (${ctx})`).toBeLessThanOrEqual(width >= 1024 ? 350 : 365);
        expect(metrics.rightColDiff, `H04 desktop height aligned with right cards (${ctx})`).toBeLessThanOrEqual(4);
        if (width > 1100) {
          expect(metrics.headingSize, `H02 desktop 32px heading (${ctx})`).toBe(32);
          expect(metrics.copyWidthRatio, `H01 desktop ~50:50 ratio (${ctx})`).toBeCloseTo(0.5, 1);
          expect(metrics.sameRowButtons, `Desktop buttons side-by-side (${ctx})`).toBe(true);
        } else {
          expect(metrics.headingSize, `H03 narrow desktop 28px heading (${ctx})`).toBe(28);
        }
      } else if (width >= 640) {
        expect(metrics.frameHeight, `H05 tablet compact min height (${ctx})`).toBeGreaterThanOrEqual(270);
        expect(metrics.frameHeight, `H05 tablet compact max height (${ctx})`).toBeLessThanOrEqual(305);
        expect(metrics.headingSize, `H05 tablet 28px heading (${ctx})`).toBe(28);
        expect(metrics.copyWidthRatio, `H05 tablet ~55:45 ratio (${ctx})`).toBeCloseTo(0.55, 1);
        expect(metrics.sameRowButtons, `H05 tablet buttons side-by-side (${ctx})`).toBe(true);
      } else {
        expect(metrics.headingSize, `H06 mobile heading >=22px (${ctx})`).toBeGreaterThanOrEqual(22);
        expect(metrics.headingSize, `H06 mobile heading <=24px (${ctx})`).toBeLessThanOrEqual(24);
        expect(metrics.frameHeight, `H06 mobile compact vertical height (${ctx})`).toBeGreaterThanOrEqual(268);
        expect(metrics.frameHeight, `H06 mobile compact vertical height cap (${ctx})`).toBeLessThanOrEqual(330);
        expect(metrics.sameRowButtons, `H08 mobile equal-width bottom row (${ctx})`).toBe(true);
      }
    }
  }
});

test('H14–H17, H20, H35: desktop hover/focus edge arrows do not overlap copy and pause/resume controls autoplay', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Desktop hover, focus, non-overlap and pause/resume verification');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?action=home-2&lang=en');

  const slider = page.getByTestId('slider2');
  const frame = slider.getByTestId('home2-desktop-hero');
  const prevBtn = slider.getByRole('button', { name: 'Previous slide' });
  const nextBtn = slider.getByRole('button', { name: 'Next slide' });
  const pauseBtn = slider.getByTestId('home2-slider-pause');

  // H14: Hidden by default
  await expect(prevBtn).toBeHidden();
  await expect(nextBtn).toBeHidden();
  await expect(pauseBtn).toBeHidden();

  // H15: Revealed on hover, zero overlap between left arrow and copy/actions
  await slider.hover();
  await expect(prevBtn).toBeVisible();
  await expect(nextBtn).toBeVisible();
  await expect(pauseBtn).toBeVisible();

  const overlapAudit = await slider.evaluate((root) => {
    const prev = root.querySelector<HTMLElement>('.home2-slider2__arrow--prev')!.getBoundingClientRect();
    const surface = root.querySelector<HTMLElement>('.home2-slider2__arrow--prev .home2-slider2__control-surface')!.getBoundingClientRect();
    const heading = root.querySelector<HTMLElement>('h1')!.getBoundingClientRect();
    const desc = root.querySelector<HTMLElement>('.home2-slider2__copy p')!.getBoundingClientRect();
    const pay = root.querySelector<HTMLElement>('[data-testid="home2-pay"]')!.getBoundingClientRect();
    return {
      prevHitW: Math.round(prev.width),
      prevHitH: Math.round(prev.height),
      surfaceW: Math.round(surface.width),
      surfaceH: Math.round(surface.height),
      prevRight: prev.right,
      headingLeft: heading.left,
      descLeft: desc.left,
      payLeft: pay.left,
    };
  });
  expect(overlapAudit.prevHitW).toBeGreaterThanOrEqual(44);
  expect(overlapAudit.prevHitH).toBeGreaterThanOrEqual(44);
  expect(overlapAudit.surfaceW).toBeGreaterThanOrEqual(28);
  expect(overlapAudit.surfaceW).toBeLessThanOrEqual(32);
  expect(overlapAudit.prevRight, 'Left arrow never covers heading').toBeLessThanOrEqual(overlapAudit.headingLeft + 1);
  expect(overlapAudit.prevRight, 'Left arrow never covers description').toBeLessThanOrEqual(overlapAudit.descLeft + 1);
  expect(overlapAudit.prevRight, 'Left arrow never covers Pay button').toBeLessThanOrEqual(overlapAudit.payLeft + 1);

  // H17: Next & Previous advance and rewind
  await nextBtn.click();
  await expect(frame).toHaveAttribute('data-active-slide', '1');
  await prevBtn.click();
  await expect(frame).toHaveAttribute('data-active-slide', '0');

  // H35: Pause/Resume toggle updates aria-pressed and data-user-paused
  await expect(pauseBtn).toHaveAttribute('aria-pressed', 'false');
  await pauseBtn.click();
  await expect(pauseBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(frame).toHaveAttribute('data-user-paused', 'true');
  await pauseBtn.click();
  await expect(pauseBtn).toHaveAttribute('aria-pressed', 'false');

  // Fade back out after pointer leaves and blur
  await page.mouse.move(0, 0);
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await expect(prevBtn).toBeHidden();

  // H16: Keyboard focus reveals controls
  await frame.focus();
  await expect(prevBtn).toBeVisible();
  await expect(nextBtn).toBeVisible();
  await expect(pauseBtn).toBeVisible();
});

test('H20, H21, H23, H28: single-banner hides controls, tablet selects desktop artwork, and touch tap reveals accessible controls', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs targeted single-banner, tablet artwork, and mobile touch checks');

  // H23 + H28: Tablet (768px) selects desktop artwork; missing mobile artwork falls back cleanly
  const rows = publishedBannerRows.map((row, index) =>
    index === 0
      ? { ...row, desktop_image_path: 'banners/intro/desktop-2172.jpg', mobile_image_path: 'banners/intro/mobile-768.png' }
      : { ...row, desktop_image_path: `banners/${row.id}/desktop-2172.jpg`, mobile_image_path: null },
  );
  const onePixelPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9U33LwAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/rest/v1/taxpay_site_banners**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(rows),
  }));
  await page.route('**/storage/v1/object/public/taxpay-banners/**', route =>
    route.fulfill({ status: 200, contentType: 'image/png', body: onePixelPng }));

  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto('/?action=home-2&lang=en');
  const firstLayer = page.getByTestId('slider2-artwork').first();
  await expect(firstLayer.locator('source')).toHaveAttribute('media', '(max-width: 639px)');
  await expect(firstLayer).toHaveAttribute('data-has-mobile-image', 'true');
  await expect(page.getByTestId('slider2-artwork').nth(1)).toHaveAttribute('data-has-mobile-image', 'false');
  await expect.poll(() => firstLayer.locator('img').evaluate((img: HTMLImageElement) => img.currentSrc))
    .toContain('desktop-2172.jpg');

  // Mobile (390px): dedicated mobile artwork loads for slide 0, fallback desktop artwork frames cleanly for slide 1,
  // and intentional touch tap reveals accessible prev/next/pause controls
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?action=home-2&lang=en');
  const mobileFirst = page.getByTestId('slider2-artwork').first();
  await expect.poll(() => mobileFirst.locator('img').evaluate((img: HTMLImageElement) => img.currentSrc))
    .toContain('mobile-768.png');

  const slider = page.getByTestId('slider2');
  const frame = slider.getByTestId('home2-desktop-hero');
  await expect(slider.locator('.home2-slider2__controls')).toBeHidden();
  await frame.evaluate((el) => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 3, isPrimary: true, clientX: 180, clientY: 220 }));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 3, isPrimary: true, clientX: 181, clientY: 220 }));
  });
  await expect(slider.locator('.home2-slider2__controls')).toBeVisible();
  await slider.getByRole('button', { name: 'Next slide' }).click();
  await expect(frame).toHaveAttribute('data-active-slide', '1');
  const fallbackLayer = page.getByTestId('slider2-artwork').nth(1);
  await expect(fallbackLayer).toHaveAttribute('data-has-mobile-image', 'false');
  await expect(fallbackLayer.locator('img')).toHaveCSS('object-fit', 'cover');
  await expect(fallbackLayer.locator('img')).toHaveCSS('object-position', '84% 100%');

  // H21: Single published banner renders zero controls and preserves payment buttons
  await page.route('**/rest/v1/taxpay_site_banners**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify([rows[0]]),
  }));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?action=home-2&lang=en');
  await expect(page.getByTestId('slider2')).toHaveAttribute('data-has-controls', 'false');
  await expect(page.getByTestId('slider2').locator('.home2-slider2__controls')).toHaveCount(0);
  await expect(page.getByTestId('home2-pay')).toBeVisible();
  await expect(page.getByTestId('home2-other')).toBeVisible();
});

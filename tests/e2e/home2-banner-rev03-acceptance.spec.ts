import { expect, test } from '@playwright/test';
import { mockPublishedBannerCms, publishedBannerRows } from './mock-published-banners';

const MOBILE_WIDTHS = [320, 360, 375, 390, 414, 430] as const;
const TABLET_WIDTHS = [640, 768, 820, 959] as const;
const DESKTOP_WIDTHS = [960, 1024, 1100, 1280, 1440, 1600, 1920] as const;

test.beforeEach(async ({ page }) => {
  await mockPublishedBannerCms(page);
});

test('H01–H13, H18, H22, H25, H30: full responsive viewport matrix across EN and BN', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs complete 17-viewport EN/BN matrix once');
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
        const prevEl = root.querySelector<HTMLElement>('.home2-slider2__arrow--prev');

        const frameRect = frameEl.getBoundingClientRect();
        const copyRect = copyEl.getBoundingClientRect();
        const headingRect = headingEl.getBoundingClientRect();
        const descRect = descEl.getBoundingClientRect();
        const actionsRect = actionsEl.getBoundingClientRect();
        const payRect = payEl.getBoundingClientRect();
        const otherRect = otherEl.getBoundingClientRect();
        const picRect = picEl.getBoundingClientRect();
        const prevRect = prevEl ? prevEl.getBoundingClientRect() : null;

        const frameCs = getComputedStyle(frameEl);
        const headingCs = getComputedStyle(headingEl);
        const descCs = getComputedStyle(descEl);
        const payCs = getComputedStyle(payEl);
        const imgCs = getComputedStyle(imgEl);
        const picCs = getComputedStyle(picEl);
        const afterCs = getComputedStyle(layerEl, '::after');

        const rightCol = frameEl.closest('section')?.parentElement?.parentElement?.querySelector<HTMLElement>('.home2-v2-type');
        const rightColRect = rightCol ? rightCol.getBoundingClientRect() : null;

        const rowDiff = Math.abs(payRect.top - otherRect.top);
        const actionFit =
          payEl.scrollWidth <= payEl.clientWidth + 1 &&
          otherEl.scrollWidth <= otherEl.clientWidth + 1 &&
          payRect.left >= actionsRect.left - 1 &&
          payRect.right <= actionsRect.right + 1 &&
          otherRect.left >= actionsRect.left - 1 &&
          otherRect.right <= actionsRect.right + 1;
        const actionsInsideCopy =
          actionsRect.left >= copyRect.left - 1 &&
          actionsRect.right <= copyRect.right + 1 &&
          actionsRect.bottom <= copyRect.bottom + 2;
        const buttonsNoOverlap = otherRect.left >= payRect.right - 1;
        const prevArrowClear =
          !prevRect ||
          prevRect.width === 0 ||
          (payRect.left >= prevRect.right - 1 && headingRect.left >= prevRect.right - 1);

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
          payWidth: Math.round(payRect.width),
          payHeight: Math.round(payRect.height),
          otherWidth: Math.round(otherRect.width),
          otherHeight: Math.round(otherRect.height),
          payInside: payRect.left >= frameRect.left - 1 && payRect.right <= frameRect.right + 1 && payRect.bottom <= frameRect.bottom + 2,
          otherInside: otherRect.left >= frameRect.left - 1 && otherRect.right <= frameRect.right + 1 && otherRect.bottom <= frameRect.bottom + 2,
          rowDiff,
          sameRowButtons: rowDiff < 2,
          actionFit,
          actionsInsideCopy,
          buttonsNoOverlap,
          prevArrowClear,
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
      expect(metrics.headingWeight, `heading weight (${ctx})`).toBe(width >= 640 ? 600 : 700);
      expect(metrics.descSize, `14px description (${ctx})`).toBe(14);
      expect(metrics.payBg, `H25 fixed primary blue (${ctx})`).toBe('rgb(47, 85, 164)');
      expect(metrics.payWidth, `>=44px Pay button width (${ctx})`).toBeGreaterThanOrEqual(44);
      expect(metrics.payHeight, `>=44px Pay button height (${ctx})`).toBeGreaterThanOrEqual(44);
      expect(metrics.otherWidth, `>=44px Other button width (${ctx})`).toBeGreaterThanOrEqual(44);
      expect(metrics.otherHeight, `>=44px Other button height (${ctx})`).toBeGreaterThanOrEqual(44);
      expect(metrics.payInside, `Pay inside frame (${ctx})`).toBe(true);
      expect(metrics.otherInside, `Other inside frame (${ctx})`).toBe(true);
      expect(metrics.rowDiff, `Payment buttons aligned <2px (${ctx})`).toBeLessThan(2);
      expect(metrics.sameRowButtons, `Payment buttons share one row (${ctx})`).toBe(true);
      expect(metrics.buttonsNoOverlap, `Payment buttons do not overlap (${ctx})`).toBe(true);
      expect(metrics.actionFit, `Payment buttons fit without clipping (${ctx})`).toBe(true);
      expect(metrics.actionsInsideCopy, `Payment actions stay inside copy zone (${ctx})`).toBe(true);
      expect(metrics.headingAboveDesc, `H10 heading above desc (${ctx})`).toBe(true);
      expect(metrics.descAboveActions, `H10 desc above actions (${ctx})`).toBe(true);
      expect(metrics.objectFit, `H11 artwork cover (${ctx})`).toBe('cover');
      expect(metrics.transform, `H11 no CSS transform distortion (${ctx})`).toBe('none');
      expect(metrics.maskImage, `H13 single gradient without double mask (${ctx})`).toBe('none');
      expect(metrics.afterBg, `H13 gradient present (${ctx})`).toContain('linear-gradient');
      expect(metrics.picFullWidth, `H07/H12 full-width artwork (${ctx})`).toBe(true);

      if (width >= 960) {
        expect(metrics.frameHeight, `H04 desktop compact min height (${ctx})`).toBeGreaterThanOrEqual(275);
        expect(metrics.frameHeight, `H04 desktop compact max height (${ctx})`).toBeLessThanOrEqual(width >= 1024 ? 340 : 365);
        expect(metrics.rightColDiff, `H04 desktop height aligned with right cards (${ctx})`).toBeLessThanOrEqual(4);
        expect(metrics.copyWidthRatio, `H01/H02 desktop 50:50 ratio (${ctx})`).toBeCloseTo(0.5, 1);
        expect(metrics.copyWidthRatio, `H01/H02 desktop 50:50 min (${ctx})`).toBeGreaterThanOrEqual(0.48);
        expect(metrics.copyWidthRatio, `H01/H02 desktop 50:50 max (${ctx})`).toBeLessThanOrEqual(0.52);
        expect(metrics.prevArrowClear, `H02 desktop prev arrow clear (${ctx})`).toBe(true);
        if (width > 1100) {
          expect(metrics.headingSize, `H02 desktop 32px heading (${ctx})`).toBe(32);
        } else {
          expect(metrics.headingSize, `H03 narrow desktop 28px heading (${ctx})`).toBe(28);
        }
      } else if (width >= 640) {
        expect(metrics.frameHeight, `H05 tablet compact min height (${ctx})`).toBeGreaterThanOrEqual(270);
        expect(metrics.frameHeight, `H05 tablet compact max height (${ctx})`).toBeLessThanOrEqual(305);
        expect(metrics.headingSize, `H05 tablet 28px heading (${ctx})`).toBe(28);
        expect(metrics.copyWidthRatio, `H03 tablet unified 50:50 ratio (${ctx})`).toBeCloseTo(0.5, 1);
        expect(metrics.copyWidthRatio, `H03 tablet 50:50 min (${ctx})`).toBeGreaterThanOrEqual(0.48);
        expect(metrics.copyWidthRatio, `H03 tablet 50:50 max (${ctx})`).toBeLessThanOrEqual(0.52);
        expect(metrics.prevArrowClear, `H03 tablet prev arrow clear (${ctx})`).toBe(true);
      } else {
        expect(metrics.headingSize, `H06 mobile heading >=22px (${ctx})`).toBeGreaterThanOrEqual(22);
        expect(metrics.headingSize, `H06 mobile heading <=24px (${ctx})`).toBeLessThanOrEqual(24);
        expect(metrics.frameHeight, `H06 mobile compact vertical height (${ctx})`).toBeGreaterThanOrEqual(268);
        expect(metrics.frameHeight, `H06 mobile compact vertical height cap (${ctx})`).toBeLessThanOrEqual(330);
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

test('ZIP58/ZIP60 1:1 desktop Home2 hero, search/help cards, and bento geometry acceptance across EN and BN', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs measurable desktop geometry verification once');
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  for (const width of DESKTOP_WIDTHS) {
    for (const lang of ['en', 'bn'] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/?action=home-2&lang=' + lang);
      await page.evaluate(() => document.fonts.ready);

      const audit = await page.evaluate(() => {
        const heroFrame = document.querySelector<HTMLElement>('.home2-slider2__frame')!;
        const heroCopy = document.querySelector<HTMLElement>('.home2-slider2__copy')!;
        const heroGrid = heroFrame.closest<HTMLElement>('.grid')!;
        const rightStack = heroGrid.children[1] as HTMLElement;
        const heroRect = heroFrame.getBoundingClientRect();
        const copyRect = heroCopy.getBoundingClientRect();
        const rightRect = rightStack.getBoundingClientRect();
        const heroTitle = document.getElementById('public-home-title')!;
        const payBtn = document.querySelector<HTMLElement>('[data-testid="home2-pay"]')!;
        const otherBtn = document.querySelector<HTMLElement>('[data-testid="home2-other"]')!;
        const actions = document.querySelector<HTMLElement>('.home2-slider2__actions')!;
        const payRect = payBtn.getBoundingClientRect();
        const otherRect = otherBtn.getBoundingClientRect();
        const actionsRect = actions.getBoundingClientRect();
        const searchHeadingWrap = document.querySelector<HTMLElement>('[data-testid="home2-record-heading"]')!;
        const searchCard = searchHeadingWrap.parentElement as HTMLElement;
        const searchInput = document.querySelector<HTMLInputElement>('[data-testid="home2-reference"]')!;
        const guideCard = rightStack.children[1].querySelector<HTMLElement>('div.rounded-\\[20px\\]')!;
        const guideBtn = document.querySelector<HTMLElement>('[data-testid="home2-card-guide-action"]')!;
        const chatBtn = document.querySelector<HTMLElement>('[data-testid="home2-card-chat-action"]')!;
        const featuresTitle = document.getElementById('features-title')!;
        const bPay = document.querySelector<HTMLElement>('[data-benefit="payments"]')!;
        const bHist = document.querySelector<HTMLElement>('[data-benefit="history"]')!;
        const bCert = document.querySelector<HTMLElement>('[data-benefit="certificates"]')!;
        const bCorr = document.querySelector<HTMLElement>('[data-benefit="corrections"]')!;
        const bAgain = document.querySelector<HTMLElement>('[data-benefit="pay-again"]')!;
        const bDrafts = document.querySelector<HTMLElement>('[data-benefit="saved-drafts"]')!;
        const bSec = document.querySelector<HTMLElement>('[data-benefit="security"]')!;
        const mainBento = bPay.closest<HTMLElement>('.grid')!;
        const bottomBento = mainBento.nextElementSibling as HTMLElement;
        const rPay = bPay.getBoundingClientRect();
        const rHist = bHist.getBoundingClientRect();
        const rCert = bCert.getBoundingClientRect();
        const rCorr = bCorr.getBoundingClientRect();
        const rAgain = bAgain.getBoundingClientRect();
        const rDrafts = bDrafts.getBoundingClientRect();
        const rSec = bSec.getBoundingClientRect();
        const searchCs = getComputedStyle(searchCard);
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          heroGap: getComputedStyle(heroGrid).columnGap,
          heroTrackPct: heroRect.width / (heroRect.width + rightRect.width),
          rightTrackPct: rightRect.width / (heroRect.width + rightRect.width),
          copyRatio: copyRect.width / heroRect.width,
          heroAspect: heroRect.width / heroRect.height,
          heroTopDiff: Math.abs(heroRect.top - rightRect.top),
          heroBottomDiff: Math.abs(heroRect.bottom - rightRect.bottom),
          rowDiff: Math.abs(payRect.top - otherRect.top),
          actionFit:
            payBtn.scrollWidth <= payBtn.clientWidth + 1 &&
            otherBtn.scrollWidth <= otherBtn.clientWidth + 1 &&
            payRect.left >= actionsRect.left - 1 &&
            otherRect.right <= actionsRect.right + 1 &&
            actionsRect.right <= copyRect.right + 1,
          titleSize: parseFloat(getComputedStyle(heroTitle).fontSize),
          titleWeight: Number(getComputedStyle(heroTitle).fontWeight),
          payWeight: Number(getComputedStyle(payBtn).fontWeight),
          otherWeight: Number(getComputedStyle(otherBtn).fontWeight),
          payShadow: getComputedStyle(payBtn).boxShadow,
          actionsGap: getComputedStyle(actions).columnGap || getComputedStyle(actions).gap,
          searchPad: [searchCs.paddingTop, searchCs.paddingRight, searchCs.paddingBottom, searchCs.paddingLeft],
          searchRadius: searchCs.borderTopLeftRadius,
          searchDescribedBy: searchInput.getAttribute('aria-describedby') || '',
          guideBg: getComputedStyle(guideCard).backgroundColor,
          guideArrowCount: guideBtn.querySelectorAll('svg').length,
          chatIconCount: chatBtn.querySelectorAll('svg').length,
          guideBtnWeight: Number(getComputedStyle(guideBtn).fontWeight),
          guideBtnClip: guideBtn.scrollWidth - guideBtn.clientWidth,
          chatBtnClip: chatBtn.scrollWidth - chatBtn.clientWidth,
          featuresSize: parseFloat(getComputedStyle(featuresTitle).fontSize),
          featuresWeight: Number(getComputedStyle(featuresTitle).fontWeight),
          mainBentoGap: getComputedStyle(mainBento).columnGap,
          mainBentoRatios: [
            rPay.width / (rPay.width + rHist.width + rCert.width),
            rHist.width / (rPay.width + rHist.width + rCert.width),
            rCert.width / (rPay.width + rHist.width + rCert.width),
          ],
          mainBentoTopDiff: Math.max(Math.abs(rPay.top - rHist.top), Math.abs(rPay.top - rCert.top)),
          mainBentoBottomDiff: Math.max(Math.abs(rPay.bottom - rHist.bottom), Math.abs(rPay.bottom - rCorr.bottom)),
          bottomBentoGap: getComputedStyle(bottomBento).columnGap,
          bottomWidthSpread: Math.max(rAgain.width, rDrafts.width, rSec.width) - Math.min(rAgain.width, rDrafts.width, rSec.width),
          bottomHeightSpread: Math.max(rAgain.height, rDrafts.height, rSec.height) - Math.min(rAgain.height, rDrafts.height, rSec.height),
          colors: {
            payments: getComputedStyle(bPay).backgroundColor,
            history: getComputedStyle(bHist).backgroundColor,
            certificates: getComputedStyle(bCert).backgroundColor,
            corrections: getComputedStyle(bCorr).backgroundColor,
            payAgain: getComputedStyle(bAgain).backgroundColor,
            savedDrafts: getComputedStyle(bDrafts).backgroundColor,
            security: getComputedStyle(bSec).backgroundColor,
          },
        };
      });

      const ctx = `${width}px/${lang}`;
      expect(audit.overflow, ctx).toBeLessThanOrEqual(2);
      expect(audit.heroGap, ctx).toBe('12px');
      expect(audit.heroTrackPct, `70:30 hero track (${ctx})`).toBeCloseTo(0.7, 2);
      expect(audit.rightTrackPct, `70:30 right track (${ctx})`).toBeCloseTo(0.3, 2);
      expect(audit.copyRatio, `50:50 inner banner (${ctx})`).toBeCloseTo(0.5, 2);
      expect(audit.rowDiff, `payment buttons aligned <2px (${ctx})`).toBeLessThan(2);
      expect(audit.actionFit, `payment buttons fit copy zone (${ctx})`).toBe(true);
      if (width > 1100) {
        expect(audit.heroAspect, `desktop ~2.8:1 aspect ratio (${ctx})`).toBeGreaterThanOrEqual(2.5);
        expect(audit.heroAspect, `desktop ~2.8:1 aspect ratio (${ctx})`).toBeLessThanOrEqual(3.1);
        expect(audit.titleSize, ctx).toBe(32);
        expect(audit.actionsGap, ctx).toBe('12px');
      } else {
        expect(audit.titleSize, ctx).toBe(28);
        expect(audit.actionsGap, ctx).toBe('8px');
      }
      expect(audit.heroTopDiff, ctx).toBeLessThanOrEqual(2);
      expect(audit.heroBottomDiff, ctx).toBeLessThanOrEqual(4);
      expect(audit.titleWeight, ctx).toBe(600);
      expect(audit.payWeight, ctx).toBe(500);
      expect(audit.otherWeight, ctx).toBe(500);
      expect(audit.payShadow, ctx).toBe('none');
      expect(audit.searchPad, ctx).toEqual(['24px', '24px', '24px', '24px']);
      expect(audit.searchRadius, ctx).toBe('20px');
      expect(audit.searchDescribedBy, ctx).toContain('home2-desktop-search-desc');
      expect(audit.guideBg, ctx).toBe('rgb(219, 237, 240)');
      expect(audit.guideArrowCount, ctx).toBe(0);
      expect(audit.chatIconCount, ctx).toBe(1);
      expect(audit.guideBtnWeight, ctx).toBe(500);
      expect(audit.guideBtnClip, ctx).toBeLessThanOrEqual(2);
      expect(audit.chatBtnClip, ctx).toBeLessThanOrEqual(2);
      expect(audit.featuresSize, ctx).toBe(28);
      expect(audit.featuresWeight, ctx).toBe(600);
      expect(audit.mainBentoGap, ctx).toBe('12px');
      expect(audit.mainBentoRatios[0], `50:25:25 col1 (${ctx})`).toBeCloseTo(0.5, 2);
      expect(audit.mainBentoRatios[1], `50:25:25 col2 (${ctx})`).toBeCloseTo(0.25, 2);
      expect(audit.mainBentoRatios[2], `50:25:25 col3 (${ctx})`).toBeCloseTo(0.25, 2);
      expect(audit.mainBentoTopDiff, ctx).toBeLessThanOrEqual(2);
      expect(audit.mainBentoBottomDiff, ctx).toBeLessThanOrEqual(4);
      expect(audit.bottomBentoGap, ctx).toBe('12px');
      expect(audit.bottomWidthSpread, ctx).toBeLessThanOrEqual(2);
      expect(audit.bottomHeightSpread, ctx).toBeLessThanOrEqual(2);
      expect(audit.colors, ctx).toEqual({
        payments: 'rgb(201, 216, 236)',
        history: 'rgb(235, 227, 218)',
        certificates: 'rgb(224, 224, 242)',
        corrections: 'rgb(237, 223, 225)',
        payAgain: 'rgb(235, 227, 218)',
        savedDrafts: 'rgb(225, 237, 224)',
        security: 'rgb(221, 232, 247)',
      });
    }
  }
});

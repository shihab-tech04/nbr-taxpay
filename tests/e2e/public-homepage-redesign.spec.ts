import { mockPublishedBannerCms } from './mock-published-banners';
import { expect, test } from '@playwright/test';
import { copy as home2Copy } from '../../src/components/screens/home2/i18n';

test('public homepage temporarily hides payment steps and FAQ, preserving entry actions', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?action=landing');

  const mobile = testInfo.project.name !== 'desktop-1280';
  await expect(page.getByRole('heading', { name: mobile ? 'Pay tax with confidence' : 'Tax payments, without the confusion' })).toBeVisible();

  // Temporarily hidden from Home only; content and User Guide remain unchanged.
  await expect(page.locator('#public-how-it-works')).toBeHidden();
  await expect(page.locator('#public-faq')).toBeHidden();
  await expect(page.locator('.public-record-discovery')).toBeVisible();
  await expect(page.locator('.public-info-topic')).toHaveCount(0);
  await expect(page.locator('.public-info-guides')).toHaveCount(0);
  await expect(page.locator('.public-more-link')).toHaveCount(0);

  await page.locator('.citizen-public-hero__actions').getByRole('button', { name: 'Pay Income Tax', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await expect(dialog.getByRole('button', { name: 'Walk-in Payment' })).toBeVisible();
  await expect(dialog.locator('[data-payer-relationship]')).toHaveCount(0);
});

test('hidden homepage FAQ remains available via the existing User Guide page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?action=landing');
  await expect(page.locator('#public-faq')).toBeHidden();
  await page.getByRole('link',{name:'Sohojkor home',exact:true}).click();
    await page.getByTestId('home2-card-guide-action').click();
  await expect(page.getByRole('heading', { name: 'Sohojkor user guide' })).toBeVisible();
});

test('Report follows heading then compact content with no redundant warnings', async ({ page }) => {
  await page.setViewportSize({ width: 1792, height: 1400 });
  await page.goto('/?action=incident');
  const report = page.locator('.public-report-page');
  await expect(report.getByRole('heading', { name: 'Report a problem' })).toBeVisible();
  await expect(report.locator('.citizen-hub-eyebrow')).toHaveCount(0);
  await expect(report.getByText('This form does not send reports or create official tickets.')).toHaveCount(0);
  await expect(report.getByText('If money was debited, contact your bank or payment provider.')).toHaveCount(0);
  await expect(report.getByLabel('Issue type')).toBeVisible();
  await expect(report.getByLabel('Short description')).toBeVisible();
  const layout = await page.evaluate(() => {
    const main = document.querySelector('#main-content')!.getBoundingClientRect();
    const section = document.querySelector('.public-report-page')!.getBoundingClientRect();
    const card = document.querySelector('.public-report-card')!.getBoundingClientRect();
    const footer = document.querySelector('.public-footer')!.getBoundingClientRect();
    return {
      cardWidth: card.width,
      horizontalOffset: Math.abs(card.left + card.width / 2 - main.left - main.width / 2),
      topGap: section.top - main.top,
      footerHeight: footer.height,
      footerBottom: footer.bottom,
      viewportHeight: window.innerHeight,
    };
  });
  expect(layout.cardWidth).toBeLessThanOrEqual(820);
  expect(layout.horizontalOffset, 'Report form must be horizontally centered').toBeLessThanOrEqual(2);
  expect(layout.topGap, 'Report heading must start near the top of the page').toBeGreaterThanOrEqual(24);
  expect(layout.topGap, 'Report must not be vertically centered on tall screens').toBeLessThanOrEqual(48);
  expect(layout.footerHeight, 'Footer itself must remain compact rather than filling the viewport').toBeLessThanOrEqual(130);
  expect(Math.abs(layout.footerBottom - layout.viewportHeight), 'Short report pages must retain a bottom-aligned footer').toBeLessThanOrEqual(4);
  await report.getByLabel('Short description').fill('A payment reference does not match my record.');
  await report.getByRole('button', { name: 'Review details' }).click();
  await expect(report.getByRole('heading', { name: 'Review your details' })).toBeVisible();
});

test('Report remains readable without horizontal overflow on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?action=incident');
  await expect(page.getByRole('heading', { name: 'Report a problem' })).toBeVisible();
  await expect(page.getByLabel('Short description')).toBeVisible();
  const geometry = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cardWidth: document.querySelector('.public-report-card')!.getBoundingClientRect().width,
  }));
  expect(geometry.overflow).toBeLessThanOrEqual(2);
  expect(geometry.cardWidth).toBeLessThanOrEqual(358);
});

test('approved dual-logo public header replaces retired navigation and retains guide/report routes', async ({page}) => {
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/?action=landing');
  const header=page.locator('.public-home-header');
  await expect(header).toBeVisible();
  await expect(header.locator('.public-home-nbr-logo')).toBeVisible();
  await expect(header.locator('.public-home-wordmark')).toBeVisible();
  await expect(header.getByRole('navigation',{name:'Primary navigation'})).toHaveCount(0);
  await expect(header.getByRole('link',{name:'Login',exact:true})).toBeVisible();
  await expect(header.getByRole('button',{name:'বাংলা'})).toBeVisible();
  await header.getByRole('link',{name:'Sohojkor home',exact:true}).click();
  await expect(page).toHaveURL(/action=home-2/);
  await page.getByTestId('home2-card-guide-action').click();
  await expect(page).toHaveURL(/action=user_guide/);
  await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
  await page.getByRole('link',{name:'Sohojkor home',exact:true}).click();
    await page.getByTestId('home2-root').getByRole('contentinfo').getByRole('button',{name:'Report',exact:true}).click();
  await expect(page).toHaveURL(/action=incident/);
  await expect(page.getByRole('heading',{name:'Report a problem'})).toBeVisible();
});

test('mobile banner preserves all five conceptual illustrations and fixed payment actions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/?action=landing');
  const carousel = page.getByRole('region', { name: 'Tax payment service banners' });
  await expect(carousel.locator('.public-hero-carousel__slide')).toHaveCount(5);
  await expect(carousel.locator('.public-information-hero__image')).toHaveCount(5);
  const expectedAssets = ['intro-v9', 'return-v9', 'advance-v9', 'withholding-v9', 'travel-v9'];
  const images = await carousel.locator('.public-information-hero__image').evaluateAll(elements =>
    elements.map(element => (element as HTMLImageElement).dataset.deferredSrc),
  );
  expectedAssets.forEach((name, index) => expect(images[index]).toContain(`taxpay-hero-${name}`));

  const shortHeading = carousel.locator('[data-banner-service="intro"] .public-hero-copy--mobile').first();
  await expect(shortHeading).toBeVisible();
  await expect(shortHeading.locator('xpath=..')).toHaveCSS('white-space', 'normal');
  await expect(carousel.locator('.public-hero-carousel__arrow').first()).toBeHidden();
  await carousel.focus();
  await page.keyboard.press('ArrowRight');
  const active = carousel.locator('.public-hero-carousel__slide').nth(1);
  await expect(active.getByRole('button', { name: 'Pay Income Tax', exact: true })).toBeVisible();
  await expect(active.getByRole('button', { name: 'Other Tax', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
});

// Banner-dependent browser checks use explicitly published CMS rows;
// unavailable CMS must not revive unpublished bundled artwork.
test.beforeEach(async ({ page }) => { await mockPublishedBannerCms(page); });


test('Home search and six-benefit panel share readable typography, spacing and corners', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Single cross-viewport design acceptance');
  for (const viewport of [{ width: 375, height: 812 }, { width: 1024, height: 800 }, { width: 1780, height: 864 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/?action=landing');
    const search = page.locator('.public-record-discovery');
    const benefits = page.locator('.public-benefits');
    await expect(search).toBeVisible();
    await expect(benefits).toBeVisible();
    await expect(benefits.locator('.public-benefits__item')).toHaveCount(6);
    const computed = await page.evaluate(() => {
      const css = (selector: string) => getComputedStyle(document.querySelector<HTMLElement>(selector)!);
      const searchStyle = css('.public-record-discovery');
      const benefitStyle = css('.public-home-sections .public-benefits');
      const searchTitle = css('.public-record-discovery__heading h2');
      const benefitTitle = css('.public-benefits__heading h2');
      const searchHelp = css('.public-record-discovery__heading p');
      const benefitHelp = css('.public-benefits__heading p');
      const benefitDescription = css('.public-benefits__copy p');
      return {
        titleSizes: [parseFloat(searchTitle.fontSize), parseFloat(benefitTitle.fontSize)],
        bodySizes: [parseFloat(searchHelp.fontSize), parseFloat(benefitHelp.fontSize),
          parseFloat(benefitDescription.fontSize)],
        radii: [parseFloat(searchStyle.borderTopLeftRadius), parseFloat(benefitStyle.borderTopLeftRadius)],
        horizontalPadding: [parseFloat(searchStyle.paddingLeft), parseFloat(benefitStyle.paddingLeft)],
        verticalPadding: [parseFloat(searchStyle.paddingTop), parseFloat(benefitStyle.paddingTop)],
        bottomPadding: [parseFloat(searchStyle.paddingBottom), parseFloat(benefitStyle.paddingBottom)],
        headingAfter: [
          parseFloat(css('.public-record-discovery__heading').marginBottom),
          parseFloat(css('.public-benefits__heading').marginBottom),
        ],
        subtitleBefore: [
          parseFloat(searchHelp.marginTop),
          parseFloat(benefitHelp.marginTop),
        ],
        icons: [...document.querySelectorAll<HTMLElement>('.public-benefits__item')].map(item => {
          const iconStyle = getComputedStyle(item.querySelector<HTMLElement>('.public-benefits__icon')!);
          return { id: item.dataset.benefit, background: iconStyle.backgroundColor,
            foreground: iconStyle.color, image: iconStyle.backgroundImage };
        }),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(computed.titleSizes[0], 'record search uses lighter responsive section role').toBe(viewport.width < 768 ? 18 : 20);
    expect(computed.titleSizes[1], 'benefits title matches search in lighter section tier').toBe(viewport.width < 768 ? 18 : 20);
    expect(Math.min(...computed.bodySizes.slice(0,2)), 'home helper text uses the restrained 14px tier').toBe(14);
    expect(computed.bodySizes[2], 'benefit details retain the approved 14px baseline').toBeGreaterThanOrEqual(14);
    expect(computed.radii, 'matching understated home card corners').toEqual([10,10]);
    expect(computed.horizontalPadding[0], 'same left/right insets').toBe(computed.horizontalPadding[1]);
    expect(computed.verticalPadding[0], 'same top inset').toBe(computed.verticalPadding[1]);
    expect(computed.bottomPadding[0], 'same bottom inset').toBe(computed.bottomPadding[1]);
    expect(computed.headingAfter[0], 'equal heading-to-control/grid spacing').toBe(computed.headingAfter[1]);
    expect(computed.subtitleBefore[0], 'equal title-to-subtitle spacing').toBe(computed.subtitleBefore[1]);
    expect(Math.min(...computed.horizontalPadding)).toBeGreaterThanOrEqual(14);
    expect(Math.min(...computed.verticalPadding)).toBeGreaterThanOrEqual(14);
    expect(computed.icons.map(icon => icon.id)).toEqual([
      'payments','certificates','corrections','history','pay-again','saved-drafts']);
    expect(new Set(computed.icons.map(icon => icon.background)).size).toBe(6);
    expect(new Set(computed.icons.map(icon => icon.foreground)).size).toBe(6);
    expect(computed.icons.every(icon => icon.image === 'none'), 'flat icons, no gradients').toBe(true);
    expect(computed.overflow, 'no horizontal overflow at ' + viewport.width).toBeLessThanOrEqual(2);
    await expect(page.getByRole('searchbox', { name: 'Search payment records by reference' })).toBeVisible();
  }
});


test('six connected benefit cells have soft non-moving hover/focus shadows and clean nested corners', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Focused desktop hover and mobile corner acceptance');
  for (const width of [375, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/?action=landing');
    const measures = await page.evaluate(() => {
      const select = (selector: string) => getComputedStyle(document.querySelector<HTMLElement>(selector)!);
      return {
        outer: [select('.public-record-discovery').borderTopLeftRadius,
          select('.public-benefits').borderTopLeftRadius],
        searchInput: select('.public-record-search').borderTopLeftRadius,
        grid: select('.public-benefits__grid').borderTopLeftRadius,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    expect(measures.outer).toEqual(['10px','10px']);
    expect(measures.searchInput).toBe('8px');
    if (width >= 981) expect(measures.grid, 'connected six-cell grid has rounded outer corners').toBe('16px');
    expect(measures.overflow).toBeLessThanOrEqual(2);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?action=landing');
  const cards = page.locator('.public-benefits__item');
  await expect(cards).toHaveCount(6);
  for (const card of await cards.all()) {
    const before = await card.boundingBox();
    await expect(card).toHaveCSS('box-shadow', 'none');
    await card.hover();
    await expect(card).not.toHaveCSS('box-shadow', 'none');
    const after = await card.boundingBox();
    expect(after?.x).toBeCloseTo(before!.x, 1);
    expect(after?.y).toBeCloseTo(before!.y, 1);
    expect(after?.height).toBeCloseTo(before!.height, 1);
    expect(after?.width).toBeCloseTo(before!.width, 1);
  }

  await page.mouse.move(0,0);
  const first = cards.first();
  await expect(first.getByRole('link')).toHaveCount(0);
  await expect(first.getByRole('button')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion:'reduce' });
  await expect(first).toHaveCSS('transition-duration','0s');
  const cornerRadii = await cards.evaluateAll(items => items.map(item => {
    const css = getComputedStyle(item);
    return [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomLeftRadius, css.borderBottomRightRadius];
  }));
  expect(cornerRadii).toEqual([
    ['16px', '0px', '0px', '0px'],
    ['0px', '0px', '0px', '0px'],
    ['0px', '16px', '0px', '0px'],
    ['0px', '0px', '16px', '0px'],
    ['0px', '0px', '0px', '0px'],
    ['0px', '0px', '0px', '16px'],
  ]);
});

test('Home 2 and explicit Original Home retain their existing payment entry', async ({page})=>{
  await page.goto('/?action=landing');
  await expect(page.getByTestId('home2-root')).toHaveCount(0);
  await expect(page.locator('.public-benefits__item')).toHaveCount(6);
  await expect(page.getByRole('link',{name:'Home 2',exact:true})).toHaveCount(0);
  await page.locator('.public-footer__identity a').click();
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page).toHaveURL(/action=home-2/);
  await page.reload();
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await page.getByTestId('home2-pay').click();
  await expect(page.getByRole('dialog',{name:'Pay Tax'}).getByRole('button',{name:'Walk-in Payment'})).toBeVisible();
  await page.goto('/?action=home-2');
  await expect(page.getByTestId('home2-root').getByRole('contentinfo').locator('a[href*="action=landing"], a[href*="action=home-3"]')).toHaveCount(0);
  await page.goto('/?action=landing');
  await expect(page.getByTestId('home2-root')).toHaveCount(0);
  await expect(page.locator('.public-benefits__item')).toHaveCount(6);
});
test('Home 2 bilingual responsive layout keeps all actions available', async ({page}, info)=>{
  for(const lang of ['en','bn']){
    await page.goto('/?action=home-2&lang='+lang);
    const root=page.getByTestId('home2-root');
    await expect(root).toBeVisible();
    await expect(root).toHaveAttribute('data-design','uploaded-mobile-bento');
    await expect(root).toHaveAttribute('data-viewport',(page.viewportSize()?.width ?? 1280)>=960?'desktop':'mobile');
    await expect(root.getByTestId('home2-pay')).toBeVisible();
    await expect(root.getByTestId('home2-other')).toBeVisible();
    await expect(root.getByTestId('home2-reference')).toBeVisible();
    await expect(root.getByRole('banner')).toBeVisible();
    await expect(root.getByRole('contentinfo')).toBeVisible();
    await expect(page.locator('.public-home-header')).toHaveCount(0);
    await expect(page.locator('.citizen-bottom-nav')).toHaveCount(0);
    await page.screenshot({path:`test-results/screenshots/sohojkor-home-rhythm-home2-${info.project.name}-${lang}.png`,fullPage:true,animations:'disabled'});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
});


test('Home 2 uploaded design uses actual record lookup rather than prototype response', async ({page})=>{
  await page.goto('/?action=home-2');
  const root=page.getByTestId('home2-root');
  await root.getByTestId('home2-reference').fill('HOME2-CHECK-123');
  await root.getByTestId('home2-reference').press('Enter');
  await expect(page).toHaveURL(/action=verify/);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page).not.toHaveURL(/HOME2-CHECK-123/);
});


test('Imported Home 2 retains source typography and never clips desktop hero or guide controls',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Cross-viewport source typography acceptance');
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const width of [960,1024,1280,1920]){
    await page.setViewportSize({width,height:900});
    for(const lang of ['en','bn']){
      await page.goto('/?action=home-2&lang='+lang);
      const root=page.getByTestId('home2-root');
      await expect(root).toBeVisible();
      await page.evaluate(()=>document.fonts.ready);
      const hero=root.getByTestId('home2-desktop-hero');
      const copy=root.getByTestId('home2-hero-copy');
      await expect(copy.locator('p').first()).toHaveCSS('font-size','14.5px');
      await expect(copy.locator('li')).toHaveCount(0);
      await expect(root.getByTestId('home2-card-guide-action')).toHaveCSS('font-size','13px');
      const outer=await hero.boundingBox();
      for(const id of ['home2-pay','home2-other']){
        const action=await root.getByTestId(id).boundingBox();
        expect(action!.y+action!.height,'payment actions remain inside the hero').toBeLessThanOrEqual(outer!.y+outer!.height+1);
      }
      for(const id of ['home2-card-guide-action','home2-card-chat-action']){
        const action=root.getByTestId(id);
        await expect(action).toBeVisible();
        expect(await action.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      }
      await root.getByTestId('home2-help-trigger').click();
      for(const id of ['home2-guide-action','home2-chat-action']){
        const action=root.getByTestId(id);
        expect(await action.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    }
  }
});


test('Home 2 matches the new uploaded Bento palette and monoline artwork',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const lang of ['en','bn']){
    await page.goto('/?action=home-2&lang='+lang);
    const root=page.getByTestId('home2-root');
    const desktop=(page.viewportSize()?.width??1280)>=960;
    const labels=lang==='en'?['All tax payments','Payment history','Tax certificates','Corrections & requests','Pay again','Saved drafts']:['সকল কর পরিশোধ','পেমেন্টের ইতিহাস','কর সনদ','সংশোধন ও অনুরোধ','আবার পরিশোধ','সংরক্ষিত খসড়া'];
    const colors=['rgb(165, 188, 225)','rgb(227, 221, 212)','rgb(206, 207, 235)','rgb(227, 210, 212)',desktop?'rgb(227, 221, 212)':'rgb(204, 228, 235)','rgb(213, 230, 212)'];
    for(const [i,label] of labels.entries()){
      const tile=root.getByRole('button').filter({has:page.getByRole('heading',{name:label,exact:true})});
      await expect(tile).toBeVisible();
      await expect(tile).toHaveCSS('background-color',colors[i]);
      await expect(tile.locator('.home2-line-art svg')).toHaveCount(1);
    }
    await expect(root.getByRole('heading',{name:lang==='en'?'New to paying online?':'অনলাইনে কর দেওয়া নতুন?',exact:true})).toBeVisible();
    await expect(root.getByTestId('home2-card-guide-action')).toBeVisible();
    await expect(root.getByTestId('home2-card-chat-action')).toBeVisible();
    await root.getByTestId('home2-help-trigger').click();
    await expect(root.getByTestId('home2-guide-action')).toBeVisible();
    await expect(root.getByTestId('home2-chat-action')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(root.getByTestId('home2-help-trigger')).toBeFocused();
    await expect(root.getByTestId('slider2').locator('[data-testid="slider2-artwork"][data-active="true"] img')).toHaveCount(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
});


test('Home 2 primary banner omits the eyebrow and trust labels in both languages',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const lang of ['en','bn']){
    await page.goto('/?action=home-2&lang='+lang);
    const root=page.getByTestId('home2-root');
    const hero=root.getByTestId('home2-primary-slide');
    await expect(hero.getByRole('heading',{level:1})).toBeVisible();
    await expect(hero.locator('p')).toBeVisible();
    await expect(hero.getByTestId('home2-pay')).toBeVisible();
    await expect(hero.getByTestId('home2-other')).toBeVisible();
    await expect(root.getByTestId('home2-other')).toBeVisible();
    for(const label of ['Income tax, simplified','Secure payment','Instant challan','Receipts kept','আয়কর, সহজভাবে','নিরাপদ পেমেন্ট','তাৎক্ষণিক চালান','রসিদ সংরক্ষিত থাকে']){
      await expect(hero.getByText(label,{exact:true})).toHaveCount(0);
    }
    await expect(root.getByTestId('slider2').locator('[data-testid="slider2-artwork"][data-active="true"] img')).toHaveCount(1);
  }
});


test('Home 3 direct review remains available without exposing retired footer links and preserves existing payment entry', async ({ page }) => {
  await page.goto('/?action=landing&lang=en');
  await expect(page.getByRole('link',{name:'Home 3',exact:true})).toHaveCount(0);
  await page.goto('/?action=home-3&lang=en');
  await expect(page).toHaveURL(/action=home-3/);
  const home=page.getByTestId('home3-root');
  await expect(home).toBeVisible();
  await expect(home.getByRole('heading',{name:/Pay and Manage\s*Your Taxes Digitally/i})).toBeVisible();
  await expect(home.getByText('Find your payment record',{exact:true}).filter({visible:true})).toBeVisible();
  await expect(home.getByRole('heading',{name:'Payment history',exact:true})).toBeVisible();
  await expect(home.getByRole('heading',{name:'Tax certificates',exact:true})).toBeVisible();
  await expect(home.getByRole('heading',{name:'Corrections & requests',exact:true})).toBeVisible();
  await expect(home.locator('a[href="#"]')).toHaveCount(0);
  await expect.poll(()=>home.locator('img').evaluateAll(imgs=>imgs.every(i=>i instanceof HTMLImageElement&&i.complete&&i.naturalWidth>0))).toBe(true);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  await expect(home.getByRole('link',{name:/Pay\s+Gift Tax/})).toBeVisible();
  await expect(home.getByRole('link',{name:/Pay\s+Travel Tax/})).toBeVisible();
  if ((page.viewportSize()?.width ?? 1280)>=640) {
    await home.getByRole('button',{name:'Search',exact:true}).click();
    await expect(home.getByRole('alert')).toHaveText('Enter a payment reference.');
  } else {
    await home.getByRole('link',{name:/Find your payment record/}).click();
    await expect(page).toHaveURL(/action=verify/);
    await page.goto('/?action=home-3&lang=en');
  }
  await home.getByRole('link',{name:'Pay Income Tax',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Pay Tax'}).getByRole('button',{name:'Walk-in Payment'})).toBeVisible();
  await page.getByRole('dialog',{name:'Pay Tax'}).getByRole('button',{name:'Close payment services'}).click();
  await expect(home).toBeVisible();
  await home.getByRole('link',{name:'National Board of Revenue home',exact:true}).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
});
test('Home 3 direct URL and Bengali translation retain the separate Home 2 route', async ({page})=>{
  await page.goto('/?action=home-3&lang=bn');
  await expect(page.getByTestId('home3-root').getByRole('heading',{name:/ডিজিটাল পদ্ধতিতে কর/})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  await page.getByTestId('home3-root').getByRole('link',{name:'Home 2',exact:true}).click();
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page.getByTestId('home2-root').getByRole('contentinfo').getByRole('link',{name:'Home 3',exact:true})).toHaveCount(0);
});

test('Home 2 uses one section heading, a quiet dashboard button and white payment search card', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const desktop=(page.viewportSize()?.width??1280)>=960;
  for(const lang of ['en','bn']){
    await page.goto('/?action=home-2&lang='+lang);
    const root=page.getByTestId('home2-root');
    const heading=root.locator('#features-title');
    await expect(heading).toHaveText(lang==='en'?'Everything in one place':'সবকিছু এক জায়গায়');
    await expect(heading).toBeVisible();
    for(const removed of ['Services','Pay, organise and track your taxes.','সেবাসমূহ','কর পরিশোধ, সংরক্ষণ ও ট্র্যাক করুন।']){
      await expect(root.getByText(removed,{exact:true})).toHaveCount(0);
    }
    await expect(root.getByTestId('home2-record-heading').locator('..')).toHaveCSS('background-color','rgb(255, 255, 255)');
    await expect(root.getByTestId('home2-reference')).toBeVisible();
    const dashboard=root.getByTestId('home2-dashboard-action');
    if(desktop){
      await expect(dashboard).toBeVisible();
      await expect(dashboard).toHaveCSS('background-color','rgb(255, 255, 255)');
      await expect(dashboard).toHaveText(lang==='en'?'Login to your dashboard':'ড্যাশবোর্ড দেখতে লগইন করুন');
      const button=await dashboard.boundingBox();
      expect(button!.height).toBeGreaterThanOrEqual(40);
      await dashboard.focus();
      await expect(dashboard).toBeFocused();
    } else await expect(dashboard).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
});

test('Slider 2 artwork fills desktop top and bottom without moving the approved copy or payment buttons',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Desktop letterbox regression across viewport widths');
  test.setTimeout(90000);
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const width of [960,1024,1280,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/?action=home-2&lang=en');
    const frame=page.getByTestId('slider2').getByRole('region');
    const art=frame.locator('[data-testid="slider2-artwork"][data-active="true"] img');
    await expect(art).toHaveCSS('object-fit','cover');
    await expect(art).toHaveCSS('object-position','100% 50%');
    const pay=frame.getByTestId('home2-pay');
    const other=page.getByTestId('home2-other');
    // Capture the settled initial slide, not the fallback-font layout while the
    // first banner/font resources are still loading. Keep the exact 1px gate.
    await expect(pay).toBeVisible();
    await expect(other).toBeVisible();
    await expect.poll(()=>art.evaluate((image:HTMLImageElement)=>image.complete&&image.naturalWidth>0&&image.naturalHeight>0)).toBe(true);
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));});
    const payBefore=await pay.boundingBox();
    const otherBefore=await other.boundingBox();
    expect(payBefore&&otherBefore).toBeTruthy();
    for(let i=1;i<=5;i++){
      await page.getByTestId('slider2').getByRole('button',{name:'Go to slide '+i}).click();
      await expect(frame).toHaveAttribute('data-active-slide',String(i-1));
      await expect.poll(()=>art.evaluate((image:HTMLImageElement)=>image.complete && image.naturalWidth>0 && image.naturalHeight>0)).toBe(true);
      const b=await frame.boundingBox(), image=await art.boundingBox();
      expect(Math.abs(image!.y-b!.y)).toBeLessThanOrEqual(2);
      expect(Math.abs(image!.y+image!.height-b!.y-b!.height)).toBeLessThanOrEqual(2);
      const result=await art.evaluate((image:HTMLImageElement)=>{
        const fit=getComputedStyle(image).objectFit;
        const w=image.clientWidth,h=image.clientHeight;
        const scale=fit==='cover'?Math.max(w/image.naturalWidth,h/image.naturalHeight):Math.min(w/image.naturalWidth,h/image.naturalHeight);
        return {fillWidth:image.naturalWidth*scale>=w-.5,fillHeight:image.naturalHeight*scale>=h-.5};
      });
      expect(result).toEqual({fillWidth:true,fillHeight:true});
      const pos=await pay.boundingBox();
      expect(Math.abs(pos!.x-payBefore!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(pos!.y-payBefore!.y)).toBeLessThanOrEqual(1);
      await expect(other).toBeVisible();
      const otherPos=await other.boundingBox();
      expect(Math.abs(otherPos!.x-otherBefore!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(otherPos!.y-otherBefore!.y)).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
});

test('Slider 2 protects complete bilingual description lines and removes the All Tax Payments badge', async ({page},info)=>{
  test.setTimeout(90000);
  await page.emulateMedia({reducedMotion:'reduce'});
  const desktop=info.project.name==='desktop-1280';
  const widths=desktop?[960,1280,1920]:[page.viewportSize()!.width];
  for(const width of widths){
    await page.setViewportSize({width,height:900});
    for(const lang of ['en','bn']){
      await page.goto('/?action=home-2&lang='+lang);
      const root=page.getByTestId('home2-root');
      const slider=root.getByTestId('slider2');
      const frame=slider.getByRole('region');
      const body=frame.locator('.home2-slider2__copy p');
      await expect(body).toBeVisible();
      await expect(body).toHaveCSS('white-space','normal');
      await expect(body).toHaveCSS('overflow','visible');
      const copy=root.getByTestId('home2-all-payments-copy');
      await expect(copy.getByRole('heading',{name:lang==='en'?'All tax payments':'সকল কর পরিশোধ',exact:true})).toBeVisible();
      await expect(root.getByText(/^(Start here|এখান থেকে শুরু)$/i)).toHaveCount(0);
      const paymentCard=copy.locator('xpath=ancestor::button[1]');
      await expect(paymentCard.locator('ol li')).toHaveCount(3);
      await expect(paymentCard.getByText(lang==='en'?'Yourself':'নিজের জন্য',{exact:true})).toBeVisible();
      await expect(paymentCard.getByText(lang==='en'?'Family':'পরিবার',{exact:true})).toBeVisible();
      // Check every actual text line against the frame and its solid fade edge.
      for(let index=0;index<5;index++){
        await slider.getByRole('button',{name:lang==='en'?'Go to slide '+(index+1):'স্লাইড '+(index+1),exact:true}).click();
        await expect(frame).toHaveAttribute('data-active-slide',String(index));
        const result=await body.evaluate(p=>{
          const frame=p.closest('.home2-slider2__frame') as HTMLElement;
          const copy=p.closest('.home2-slider2__copy') as HTMLElement;
          const active=frame.querySelector('.home2-slider2__layer[data-active=true]')!;
          const span=Array.from(p.querySelectorAll('span')).find(x=>getComputedStyle(x).display!=='none')!;
          const range=document.createRange();range.selectNodeContents(span);
          const bounds=frame.getBoundingClientRect(), cb=copy.getBoundingClientRect();
          const pb=p.getBoundingClientRect();
          const cp=getComputedStyle(copy), ps=getComputedStyle(p);
          const right=Math.min(cb.right-parseFloat(cp.paddingRight),pb.right);
          const lines=Array.from(range.getClientRects()).filter(x=>x.width>0&&x.height>0);
          const gradient=getComputedStyle(active,'::after').backgroundImage;
          const desktop=window.innerWidth>=960;
          const probe=document.createElement('div');
          probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none;height:0;left:0;width:var(--slider2-text-edge)';
          frame.appendChild(probe);
          const edge=probe.getBoundingClientRect().right;probe.remove();
          return {lineCount:lines.length,inside:lines.every(r=>r.left>=bounds.left-1&&r.right<=right+1&&r.bottom<=bounds.bottom+1),
            protected:!desktop||lines.every(r=>r.right<=edge+1),
            readableFade:gradient.includes('linear-gradient')&&gradient.includes('transparent')||gradient.includes('linear-gradient')&&gradient.includes('rgba(0, 0, 0, 0)'),
            noTextOverflow:p.scrollWidth<=p.clientWidth+1&&p.scrollHeight<=p.clientHeight+1,
            noClamp:ps.webkitLineClamp==='none'||ps.webkitLineClamp==='',
          };
        });
        expect(result.lineCount).toBeGreaterThan(0);
        expect(result.inside).toBe(true);expect(result.protected).toBe(true);
        expect(result.readableFade).toBe(true);expect(result.noTextOverflow).toBe(true);expect(result.noClamp).toBe(true);
        await expect(frame.getByTestId('home2-pay')).toBeVisible();
        await expect(frame.getByTestId('home2-other')).toBeVisible();
        await expect(root.getByTestId('home2-other')).toBeVisible();
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await root.screenshot({path:'test-results/screenshots/home2-readable-'+width+'-'+lang+'.png',animations:'disabled'});
    }
  }
});


for (const lang of ['en', 'bn']) {
  test('WS01 default public homepage, CMS header and preserved links: '+lang, async ({page}) => {
    await page.goto('/?lang='+lang);
    const root = page.getByTestId('home2-root');
    await expect(root).toBeVisible();
    const header = root.getByRole('banner');
    const brand = header.getByTestId('home2-header-brand');
    const nbr = brand.getByTestId('home2-nbr-logo');
    const divider = brand.getByTestId('home2-brand-divider');
    const sohojkor = brand.getByTestId('home2-sohojkor-logo');
    await expect(brand.getByRole('img')).toHaveCount(2);
    await expect(nbr).toBeVisible();
    await expect(divider).toBeVisible();
    await expect(sohojkor).toBeVisible();
    await expect(nbr).toHaveAttribute('src', /nbr-original-ws01/);
    await expect.poll(() => nbr.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(793);
    await expect.poll(() => nbr.evaluate(el => (el as HTMLImageElement).naturalHeight)).toBe(157);
    await expect.poll(() => sohojkor.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const n = (await nbr.boundingBox())!;
    const d = (await divider.boundingBox())!;
    const s = (await sohojkor.boundingBox())!;
    const h = (await header.boundingBox())!;
    expect(n.x+n.width).toBeLessThan(d.x);
    expect(d.x+d.width).toBeLessThan(s.x);
    expect(s.x+s.width).toBeLessThanOrEqual(h.x+h.width);
    expect(d.width).toBeLessThanOrEqual(2);
    if (await root.getAttribute('data-viewport') === 'mobile') {
      expect(Math.abs(n.width/n.height - 1)).toBeLessThan(0.1);
      await expect(nbr).toHaveCSS('object-fit','cover');
      await expect(nbr).toHaveCSS('object-position','0% 50%');
      for (const button of await header.getByRole('button').all()) {
        const b = (await button.boundingBox())!;
        expect(Math.abs((b.y+b.height/2)-(n.y+n.height/2))).toBeLessThanOrEqual(2);
      }
    } else {
      expect(Math.abs(n.width/n.height - 793/157)).toBeLessThan(0.2);
    }
    await expect(header.getByRole('navigation')).toHaveCount(0);
    const footer = root.getByRole('contentinfo');
    await expect(footer).toBeVisible();
    const footerLogo = footer.getByTestId('home2-footer-sohojkor-logo');
    await expect(footerLogo).toBeVisible();
    await expect.poll(() => footerLogo.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect.poll(async () => (await footerLogo.getAttribute('src')) === (await sohojkor.getAttribute('src'))).toBe(true);
    await expect(footer.locator('a[href*="action=landing"], a[href*="action=home-3"]')).toHaveCount(0);
    await expect(footer.getByRole('link',{name:/^(Original Home|মূল পাতা|Home 3)$/})).toHaveCount(0);
    await expect(header.getByRole('button')).toHaveCount(2);
    await expect(root.getByTestId('home2-reference')).toBeVisible();
    await root.getByTestId('home2-help-trigger').click();
    await expect(root.getByTestId('home2-guide-action')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(await header.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    await page.goto('/?action=landing&lang='+lang);
    await expect(page.getByTestId('home2-root')).toHaveCount(0);
    await expect(page.locator('.public-benefits__item')).toHaveCount(6);
    await page.goto('/?action=home-3&lang='+lang);
    await expect(page.getByTestId('home2-root')).toHaveCount(0);
    await page.goto('/?action=home-2&lang='+lang);
    await expect(root).toBeVisible();
    await page.screenshot({path: 'test-results/screenshots/ws01-header-'+lang+'-'+(page.viewportSize()?.width??0)+'.png', animations:'disabled'});
  });
}

// Payment History reference card: informational rows only, no fake per-year downloads.
test('Home 2 Payment History reference card preserves its single action and fits EN/BN',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const lang of ['en','bn']){
    await page.goto('/?action=home-2&lang='+lang);
    const root=page.getByTestId('home2-root');
    const card=root.getByRole('button').filter({has:page.getByRole('heading',{name:lang==='en'?'Payment history':'পেমেন্টের ইতিহাস',exact:true})});
    await expect(card).toBeVisible();
    await expect(card).toContainText(lang==='en'?'Past payments, tax years and payment certificates.':'আগের পেমেন্ট, করবর্ষ ও পেমেন্ট সনদ।');
    await expect(card).not.toContainText(lang==='en'?'Past payments, tax years and receipts.':'আগের পেমেন্ট, করবর্ষ ও রসিদ।');
    const panel=card.getByTestId('home2-history-record-info');
    await expect(panel).toContainText(lang==='en'?'Each record includes':'প্রতিটি রেকর্ডে রয়েছে');
    const rows=panel.getByTestId('home2-history-record-row');
    await expect(rows).toHaveCount(3);
    const expected=lang==='en'?[['Date & amount','Every payment you have made'],['Tax year & type','Grouped for easy reference'],['Payment certificate','View available payment certificates']]:[['তারিখ ও পরিমাণ','আপনার করা প্রতিটি পেমেন্ট'],['করবর্ষ ও করের ধরন','সহজে খুঁজে পাওয়ার জন্য সাজানো'],['পেমেন্ট সনদ','উপলব্ধ পেমেন্ট সনদ দেখুন']];
    for(let i=0;i<3;i++){
      await expect(rows.nth(i)).toContainText(expected[i][0]);
      await expect(rows.nth(i)).toContainText(expected[i][1]);
      expect(await rows.nth(i).evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    }
    await expect(panel).not.toContainText(/2025–26|২০২৫–২৬/);
    await expect(card.locator('button,a,input')).toHaveCount(0);
    expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    await card.screenshot({path:'test-results/screenshots/home2-history-reference-'+info.project.name+'-'+lang+'.png',animations:'disabled'});
  }
});

// WS01: use certificate wording only for eligible documents; preserve the actual utility routes.
test('Home 2 payment record wording and unchanged destinations EN/BN', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const lang of ['en','bn'] as const) {
    const bn=lang==='bn';
    const c=home2Copy[lang];
    expect(c.trust[2]).toBe(bn?'পেমেন্ট রেফারেন্স':'Payment references');
    expect(c.slides.cert.body).toBe(bn?'যোগ্য পেমেন্টের সনদ PDF হিসেবে ডাউনলোড করুন।':'Download a certificate as a PDF for eligible payments.');
    expect(c.find.noRecordHint).toBe(bn?'আপনার চালান, টোকেন বা লেনদেনের রেফারেন্স যাচাই করুন, অথবা সব পেমেন্ট দেখতে লগইন করুন।':'Check your challan, token or transaction reference, or log in to see all your payments.');
    await page.goto('/?action=home-2&lang='+lang);
    const root=page.getByTestId('home2-root');
    await expect(root.getByText(bn?'পেমেন্টের তথ্য দেখুন':'Review payment details',{exact:true})).toBeVisible();
    await expect(root.getByText(bn?'এনক্রিপ্টেড পেমেন্ট ও পেমেন্ট রেকর্ড অনুসন্ধান।':'Encrypted payments and payment record lookup.',{exact:true})).toBeVisible();
    await expect(root.getByText(bn?'রসিদ নিন':'Get your receipt',{exact:true})).toHaveCount(0);
    await expect(root.getByText(bn?'পেমেন্টের অবস্থা ও রসিদ':'Payment status & receipt',{exact:true})).toHaveCount(0);
    await expect(root.getByText(bn?'রসিদ ও সংশোধন':'Receipts & corrections',{exact:true})).toHaveCount(0);
    await root.getByRole('button',{name:bn?'পেমেন্টের অবস্থা ও তথ্য':'Payment status & details',exact:true}).click();
    await expect(page).toHaveURL(/action=verify/);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goto('/?action=home-2&lang='+lang);
    await root.getByRole('button',{name:bn?'পেমেন্ট রেকর্ড ও সংশোধন':'Payment records & corrections',exact:true}).click();
    await expect(page).toHaveURL(/action=user_guide/);
    await expect.poll(()=>new URL(page.url()).searchParams.get('category')).toBe('records');
  }
});

// HP-06–08: latest approved hero and restored introductory card preserve existing destinations.
test('Home 2 Other Tax and Help retain bilingual action access',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const lang of ['en','bn']){
    await page.goto('/?action=home-2&lang='+lang);
    const root=page.getByTestId('home2-root');
    const card=root.getByRole('heading',{name:lang==='en'?'New to paying online?':'অনলাইনে কর দেওয়া নতুন?',exact:true}).locator('..').locator('..');
    await expect(card).toContainText(lang==='en'?'Our step-by-step guide walks you through your first payment.':'ধাপে ধাপে নির্দেশিকা আপনার প্রথম পেমেন্টে সাহায্য করবে।');
    const hero=root.getByTestId('home2-desktop-hero');
    const actions=hero.locator('.home2-slider2__actions');
    await expect(actions.getByTestId('home2-pay')).toBeVisible();
    await expect(actions.getByTestId('home2-other')).toHaveText(lang==='en'?'Other Tax':'অন্যান্য কর');
    await expect(card.getByTestId('home2-other')).toHaveCount(0);
    await expect(card.getByTestId('home2-card-guide-action')).toBeVisible();
    await expect(card.getByTestId('home2-card-chat-action')).toBeVisible();
    const payBounds=(await actions.getByTestId('home2-pay').boundingBox())!;
    const otherBounds=(await actions.getByTestId('home2-other').boundingBox())!;
    expect(otherBounds.x).toBeGreaterThanOrEqual(payBounds.x+payBounds.width-1);
    expect(Math.abs(otherBounds.y-payBounds.y)).toBeLessThanOrEqual(2);
    await actions.getByTestId('home2-other').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goto('/?action=home-2&lang='+lang);
    const trigger=root.getByTestId('home2-help-trigger');
    await trigger.focus();
    await expect(trigger).toBeFocused();
    await trigger.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded','true');
    await root.getByTestId('home2-guide-action').focus();
    await expect(root.getByTestId('home2-guide-action')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded','false');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded','true');
    await root.getByTestId('home2-chat-action').click();
    await expect(page.locator('#public-help-panel')).toBeVisible();
    await page.goto('/?action=home-2&lang='+lang);
    await trigger.click();
    await root.getByTestId('home2-guide-action').click();
    await expect(page).toHaveURL(/action=user_guide/);
    await page.goto('/?action=home-2&lang='+lang);
    await root.getByTestId('home2-card-guide-action').focus();
    await expect(root.getByTestId('home2-card-guide-action')).toBeFocused();
    await root.getByTestId('home2-card-guide-action').press('Enter');
    await expect(page).toHaveURL(/action=user_guide/);
    await page.goto('/?action=home-2&lang='+lang);
    await root.getByTestId('home2-card-chat-action').focus();
    await expect(root.getByTestId('home2-card-chat-action')).toBeFocused();
    await root.getByTestId('home2-card-chat-action').press('Enter');
    await expect(page.locator('#public-help-panel')).toBeVisible();
  }
});

// HP-03: this income-only shortcut keeps its existing action and fits narrow phones.
test('Home 2 mobile income-tax shortcut uses approved bilingual copy and preserves entry',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const width of [320,375]){
    await page.setViewportSize({width,height:812});
    for(const lang of ['en','bn']){
      await page.goto('/?action=home-2&lang='+lang);
      const root=page.getByTestId('home2-root');
      const nav=root.getByRole('navigation',{name:lang==='en'?'Home':'হোম',exact:true});
      const action=nav.getByRole('button',{name:lang==='en'?'Pay Income Tax':'আয়কর পরিশোধ করুন',exact:true});
      await expect(action).toBeVisible();
      const bounds=await action.boundingBox();
      const navBounds=await nav.boundingBox();
      expect(bounds).not.toBeNull();expect(navBounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(navBounds!.x);
      expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(navBounds!.x+navBounds!.width+1);
      expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(navBounds!.y+navBounds!.height+1);
      expect(await action.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      await action.click();
      await expect(page.getByRole('dialog')).toBeVisible();
    }
  }
});

// Temporary mobile-only header acceptance. The existing desktop test retains its original artwork checks.
for (const width of [320,390,430]) {
  test('Mobile compact header single row at '+width+'px EN and BN', async ({page}) => {
    await page.setViewportSize({width,height:844});
    for (const lang of ['en','bn']) {
      await page.goto('/?lang='+lang);
      const root=page.getByTestId('home2-root');
      await expect(root).toHaveAttribute('data-viewport','mobile');
      const header=root.getByRole('banner');
      const brand=header.getByTestId('home2-header-brand');
      const emblem=brand.getByTestId('home2-nbr-logo');
      const wordmark=brand.getByTestId('home2-sohojkor-logo');
      await expect(emblem).toBeVisible();
      await expect(wordmark).toBeVisible();
      await expect(header.getByRole('button')).toHaveCount(2);
      const n=(await emblem.boundingBox())!, s=(await wordmark.boundingBox())!, h=(await header.boundingBox())!;
      expect(Math.abs(n.width-n.height)).toBeLessThanOrEqual(1);
      expect(Math.abs(n.y+n.height/2-s.y-s.height/2)).toBeLessThanOrEqual(2);
      for(const button of await header.getByRole('button').all()) {
        const b=(await button.boundingBox())!;
        expect(Math.abs(b.y+b.height/2-n.y-n.height/2)).toBeLessThanOrEqual(2);
        expect(b.x+b.width).toBeLessThanOrEqual(h.x+h.width+1);
        expect(b.x).toBeGreaterThanOrEqual(s.x+s.width);
      }
      expect(await header.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      await expect(wordmark).toHaveCSS('object-fit','contain');
      const footer=root.getByRole('contentinfo');
      const footerLogo=footer.getByTestId('home2-footer-sohojkor-logo');
      await expect(footerLogo).toBeVisible();
      await expect.poll(()=>footerLogo.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      await expect.poll(async()=>await footerLogo.getAttribute('src')===await wordmark.getAttribute('src')).toBe(true);
      expect(await footer.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await header.screenshot({path:'test-results/screenshots/ws01-compact-header-'+width+'-'+lang+'.png',animations:'disabled'});
      await footer.screenshot({path:'test-results/screenshots/ws01-footer-'+width+'-'+lang+'.png',animations:'disabled'});
      await header.getByRole('button').first().click();
      await expect(root).toHaveAttribute('lang',lang==='en'?'bn':'en');
    }
  });
}

for (const lang of ['en','bn']) {
  test('WS01 canonical Home actions and both logo targets: '+lang, async ({page})=>{
    await page.goto('/?action=home-2&lang='+lang);
    const root=page.getByTestId('home2-root');
    await expect(root).toBeVisible();
    for (const id of ['home2-nbr-logo','home2-sohojkor-logo','home2-footer-sohojkor-logo']) {
      const logo=root.getByTestId(id);
      await expect(logo.locator('xpath=ancestor::a[1]')).toHaveAttribute('href', /action=home-2/);
      await logo.click();
      await expect(root).toBeVisible();
      await expect(page).toHaveURL(/action=home-2/);
    }
    await page.goto('/?action=incident&lang='+lang);
    const brand=page.locator('.public-home-brand:visible, .citizen-brand:visible').first();
    await expect(brand).toBeVisible();
    await brand.click();
    await expect(root).toBeVisible();
    await expect(page).toHaveURL(/action=home-2/);
    await page.goto('/?action=user_guide&lang='+lang);
    const footerLogo=page.locator('.public-footer__wordmark');
    await expect(footerLogo.locator('xpath=ancestor::a[1]')).toHaveAttribute('href', /action=home-2/);
    await footerLogo.click();
    await expect(root).toBeVisible();
    await expect(page).toHaveURL(/action=home-2/);
    await page.goto('/?action=unknown-route&lang='+lang);
    await expect(root).toBeVisible();
    await expect(page.locator('.public-record-discovery')).toHaveCount(0);
  });
}

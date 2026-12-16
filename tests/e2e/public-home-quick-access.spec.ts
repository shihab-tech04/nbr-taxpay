import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { openLegacyTaxServiceChoice } from './pay-tax-entry-helper';

test('All Tax Payments benefit opens the approved parallel chooser', async ({ page }) => {
  await page.setViewportSize({ width: 1140, height: 900 });
  await page.goto('/?action=landing&lang=en');
  const root = page.getByTestId('home2-root');
  await expect(root.locator('#features-title')).toHaveText('Everything in one place');
  const cards = root.locator('[data-benefit]');
  await expect(cards).toHaveCount(7);
  await expect(root.locator('[data-benefit="payments"]')).toHaveJSProperty('tagName', 'BUTTON');
  for (const id of ['certificates','corrections','history','pay-again','saved-drafts','security']) {
    await expect(root.locator(`[data-benefit="${id}"]`)).toHaveJSProperty('tagName', 'BUTTON');
  }
  await root.locator('[data-benefit="payments"]').click();
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('TIN',{exact:true})).toBeVisible();
  await expect(dialog.getByText('Password', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Walk-in Payment' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Login' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Walk-in Payment' }).click();
  await expect(dialog.locator('.taxpay-modal__title')).toHaveText('Taxpayer information');
  await expect(dialog.getByRole('progressbar', { name: 'Payment progress' })).toHaveAttribute('aria-valuemax', '3');
  await expect(dialog.locator('#guest-payer-name')).toHaveCount(0);
  await expect(dialog.locator('#guest-phone')).toHaveCount(0);
});

test('preserved original tax flow still has its payer/service chooser and four-stage wizard', async ({ page }) => {
  await page.goto('/?action=landing&lang=en');
  const modal = await openLegacyTaxServiceChoice(page);
  await expect(modal.locator('[data-payer-relationship]')).toHaveCount(2);
  await expect(modal.locator('[data-payment-entry]')).toHaveCount(0);
  await modal.locator('[data-payer-relationship="OTHER"]').click();
  await modal.locator('[data-payment-entry="OTHER_TAX"]').click();
  await modal.locator('[data-payment-access="GUEST"]').click();
  await expect(modal.getByRole('button',{name:'Continue',exact:true})).toBeEnabled();
  await modal.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(modal.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  await expect(modal.locator('.taxpay-modal__subtitle')).toContainText('Other Tax Payment');
});

test('wide desktop uses the available canvas without crushing the footer or lookup', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({width:1775,height:864});
  await page.goto('/?action=landing&lang=en');
  await page.evaluate(async()=>{await document.fonts.ready;});
  const visual = await page.evaluate(()=>{
    const root=document.querySelector('[data-testid="home2-root"]')!;
    const box=(el:Element)=>{
      const r=el.getBoundingClientRect();
      return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};
    };
    const footerEl=root.querySelector('footer[role="contentinfo"]')!;
    // Approved desktop footer has 5 items: 4 internal buttons + 1 external NBR publications link.
    const footerLinks=[...footerEl.querySelectorAll('nav button, nav a')]
      .map(link=>link.getBoundingClientRect());
    const overlapping=(a:DOMRect,b:DOMRect) =>
      a.left < b.right - 1 && a.right > b.left + 1 &&
      a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const footerCollision=footerLinks.some((link,index) =>
      footerLinks.some((other,j)=>j!==index && overlapping(link,other)));
    const searchHeadingEl=root.querySelector('[data-testid="home2-record-heading"]')!;
    const searchCardEl=searchHeadingEl.parentElement!;
    const searchFieldEl=root.querySelector('[data-testid="home2-reference"]')!.parentElement!;
    return {
      hero:box(root.querySelector('[data-testid="home2-desktop-hero"]')!),
      record:box(searchCardEl),
      benefits:box(root.querySelector('[aria-labelledby="features-title"]')!),
      footer:box(footerEl),
      searchHeading:box(searchHeadingEl),
      searchField:box(searchFieldEl),
      firstCard:box(root.querySelector('[data-benefit="payments"]')!),
      footerLinkCount:footerLinks.length,
      footerCollision,
      horizontalOverflow:document.documentElement.scrollWidth-window.innerWidth,
    };
  });
  expect(visual.searchHeading.bottom).toBeLessThan(visual.searchField.top);
  expect(visual.searchField.width).toBeGreaterThanOrEqual(visual.record.width*.8);
  expect(visual.firstCard.height).toBeGreaterThanOrEqual(88);
  expect(visual.footerLinkCount).toBe(5);
  expect(visual.footerCollision).toBe(false);
  expect(visual.footer.top).toBeGreaterThanOrEqual(visual.benefits.bottom);
  expect(visual.horizontalOverflow).toBeLessThanOrEqual(2);
});

test('reported tall desktop: homepage footer follows content with no blank spacer or touching links', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [
    {width:1186,height:1254},
    {width:1440,height:1254},
    {width:1775,height:1254},
  ]) {
    for (const lang of ['en','bn']) {
      await page.setViewportSize(viewport);
      await page.goto('/?action=landing&lang=' + lang);
      await page.evaluate(async () => { await document.fonts.ready; });
      const layout=await page.evaluate(() => {
        const root=document.querySelector('[data-testid="home2-root"]')!;
        const footer=root.querySelector('footer[role="contentinfo"]')!.getBoundingClientRect();
        const benefits=root.querySelector('[aria-labelledby="features-title"]')!.getBoundingClientRect();
        const shell=root.getBoundingClientRect();
        const boxes=[...root.querySelectorAll('footer[role="contentinfo"] nav button, footer[role="contentinfo"] nav a')].map(el=>el.getBoundingClientRect());
        const overlap=(a:DOMRect,b:DOMRect)=>a.left < b.right - 1 &&
          a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        return {
          benefitsBottom:benefits.bottom,
          footerTop:footer.top,
          footerHeight:footer.height,
          shellHeight:shell.height,
          shellTop:shell.top,
          shellBottom:shell.bottom,
          footerBottom:footer.bottom,
          footerOverflow:boxes.some((r,i) => boxes.some((other,j)=>i!==j && overlap(r,other))),
          horizontalOverflow:document.documentElement.scrollWidth-innerWidth,
        };
      });
      expect(layout.footerTop-layout.benefitsBottom,JSON.stringify({viewport,lang,layout})).toBeGreaterThanOrEqual(0);
      expect(layout.shellTop).toBeGreaterThanOrEqual(-1);
      expect(layout.shellBottom,JSON.stringify({viewport,lang,layout})).toBeGreaterThanOrEqual(viewport.height-2);
      expect(layout.shellHeight,JSON.stringify({viewport,lang,layout})).toBeGreaterThanOrEqual(viewport.height-2);
      expect(layout.footerHeight).toBeLessThanOrEqual(140);
      expect(layout.footerOverflow,JSON.stringify({viewport,lang,layout})).toBe(false);
      expect(layout.horizontalOverflow).toBeLessThanOrEqual(2);
    }
  }
  await page.setViewportSize({width:1186,height:1254});
  await page.goto('/?action=incident');
  // Unified PublicUnifiedChrome renders Home2DesktopFooterBar (footer[role="contentinfo"]) on ?action=incident.
  const reportFooter=await page.locator('footer[role="contentinfo"]').boundingBox();
  expect(reportFooter).not.toBeNull();
  expect(Math.abs(reportFooter!.y+reportFooter!.height-1254)).toBeLessThanOrEqual(4);
});

test('homepage viewport integrity survives 1024px breakpoint and zoom-equivalent tall screens', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const viewports = [
    {width: 1024,height: 1023},
    {width: 1024,height: 1024},
    {width: 1024,height: 1025},
    {width: 1186,height: 940},
    {width: 1186,height: 1175},
    {width: 1440,height: 900},
    {width: 1440,height: 1125},
    {width: 1775,height: 1254},
    {width: 1775,height: 1567},
  ];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto('/?action=landing&lang=en');
    await page.evaluate(async()=>{await document.fonts.ready;});
    const bounds=await page.evaluate(()=>{
      const root=document.querySelector('[data-testid="home2-root"]')!;
      const shell=root.getBoundingClientRect();
      const footer=root.querySelector('footer[role="contentinfo"]')!.getBoundingClientRect();
      const benefits=root.querySelector('[aria-labelledby="features-title"]')!.getBoundingClientRect();
      return {
        viewportHeight:innerHeight,
        shellBottom:shell.bottom,
        footerBottom:footer.bottom,
        footerTop:footer.top,
        benefitsBottom:benefits.bottom,
        horizontalOverflow:document.documentElement.scrollWidth-innerWidth,
      };
    });
    expect(bounds.shellBottom,JSON.stringify({viewport,bounds})).toBeGreaterThanOrEqual(viewport.height-2);
    expect(bounds.footerTop).toBeGreaterThanOrEqual(bounds.benefitsBottom);
    expect(bounds.horizontalOverflow).toBeLessThanOrEqual(2);
  }
});

test('professionally balanced Home padding and vertical rhythm at normal and zoom-equivalent widths', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const screens = [
    {width:1186,height:1254},
    {width:1194,height:1268},
    {width:1440,height:1254},
    {width:1775,height:1254},
    {width:2048,height:1016},
    {width:3072,height:1524},
  ];
  for(const viewport of screens) {
    for (const lang of ['en','bn']) {
      await page.setViewportSize(viewport);
      await page.goto('/?action=landing&lang='+lang);
      await page.evaluate(async()=>{await document.fonts.ready;});
      const layout=await page.evaluate(() => {
        const root=document.querySelector('[data-testid="home2-root"]')!;
        const cards=[...root.querySelectorAll('[data-benefit]')].map(el=>el.getBoundingClientRect());
        const benefits=root.querySelector('[aria-labelledby="features-title"]')!.getBoundingClientRect();
        const footer=root.querySelector('footer[role="contentinfo"]')!.getBoundingClientRect();
        return {
          headingToFooter:footer.top-benefits.bottom,
          cardsCount:cards.length,
          cardHeight:cards[0].height,
          horizontalOverflow:document.documentElement.scrollWidth-innerWidth,
        };
      });
      expect(layout.cardsCount).toBe(7);
      expect(layout.cardHeight).toBeGreaterThanOrEqual(108);
      expect(layout.headingToFooter).toBeGreaterThanOrEqual(0);
      expect(layout.horizontalOverflow).toBeLessThanOrEqual(2);
      if (lang === 'en' && [1194, 1440, 3072].includes(viewport.width)) {
        await mkdir('test-results/screenshots', { recursive: true });
        const project = test.info().project.name.replace(/[^a-z0-9-]/gi, '-');
        await page.screenshot({
          path: `test-results/screenshots/sohojkor-home-rhythm-${viewport.width}x${viewport.height}-${project}.png`,
          fullPage: true,
        });
      }
    }
  }
});

test('record search and benefits share a restrained, left-aligned desktop heading hierarchy', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
    { width: 1775, height: 864 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/?action=landing&lang=en');
    await page.evaluate(async () => { await document.fonts.ready; });

    const measurements = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="home2-root"]')!;
      const headingWrap = root.querySelector('[data-testid="home2-record-heading"]')!;
      const recordTitle = headingWrap.querySelector('h2')!.getBoundingClientRect();
      const recordDescription = headingWrap.querySelector('p')!.getBoundingClientRect();
      const search = root.querySelector('[data-testid="home2-reference"]')!.parentElement!.getBoundingClientRect();
      const searchSection = headingWrap.parentElement!.getBoundingClientRect();
      return {
        recordTitleX: recordTitle.left,
        recordDescriptionX: recordDescription.left,
        recordDescriptionY: recordDescription.top,
        recordTitleBottom: recordTitle.bottom,
        searchY: search.top,
        recordDescriptionBottom: recordDescription.bottom,
        searchWidth: search.width,
        sectionWidth: searchSection.width,
        documentWidthOverflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    expect(Math.abs(measurements.recordTitleX - measurements.recordDescriptionX)).toBeLessThanOrEqual(2);
    expect(measurements.recordDescriptionY).toBeGreaterThanOrEqual(measurements.recordTitleBottom);
    expect(measurements.searchY).toBeGreaterThan(measurements.recordDescriptionBottom);
    expect(measurements.searchWidth).toBeGreaterThanOrEqual(measurements.sectionWidth * .8);
    expect(measurements.documentWidthOverflow).toBeLessThanOrEqual(2);
  }
});

test('payment-record lookup keeps the new readable heading and consistent card geometry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?action=landing&lang=en');
  await page.evaluate(async () => { await document.fonts.ready; });

  const headingWrap = page.getByTestId('home2-record-heading');
  const panel = headingWrap.locator('..');
  await expect(headingWrap.getByRole('heading', { name: 'Find a payment record' })).toBeVisible();
  await expect(headingWrap.locator('p')).toHaveText(
    'Search by challan, token or transaction reference.'
  );
  const layout = await panel.evaluate(el => {
    const r = el.getBoundingClientRect();
    const heading = el.querySelector('[data-testid="home2-record-heading"]')!.getBoundingClientRect();
    const form = el.querySelector('[data-testid="home2-reference"]')!.parentElement!.getBoundingClientRect();
    const button = el.querySelector('button[type="submit"]')!.getBoundingClientRect();
    return {
      panelHeight: r.height,
      panelRadius: parseFloat(getComputedStyle(el).borderTopLeftRadius),
      bg: getComputedStyle(el).backgroundColor,
      headingBottom: heading.bottom,
      formTop: form.top,
      formHeight: form.height,
      formWidth: form.width,
      panelWidth: r.width,
      buttonWidth: button.width,
    };
  });
  expect(layout.panelHeight).toBeGreaterThanOrEqual(108);
  expect(layout.panelRadius).toBe(20);
  expect(layout.headingBottom).toBeLessThan(layout.formTop);
  expect(layout.formHeight).toBeGreaterThanOrEqual(46);
  expect(layout.formHeight).toBeLessThanOrEqual(56);
  expect(layout.formWidth).toBeGreaterThanOrEqual(layout.panelWidth * .8);
  expect(layout.buttonWidth).toBeGreaterThanOrEqual(40);
  expect(layout.bg).not.toBe('rgba(0, 0, 0, 0)');
  await expect(page.getByTestId('home2-reference')).toHaveAttribute('placeholder',
    'Challan, token or reference');
});

test('desktop search keeps consistent inset across height breakpoints', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const height of [959, 960]) {
    for (const lang of ['en','bn']) {
      await page.setViewportSize({width:1151,height});
      await page.goto('/?action=landing&lang='+lang);
      await page.evaluate(async()=>{await document.fonts.ready;});
      const measurements=await page.getByTestId('home2-record-heading').locator('..').evaluate(el=>{
        const style=getComputedStyle(el);
        return {
          top:parseFloat(style.paddingTop),
          bottom:parseFloat(style.paddingBottom),
          left:parseFloat(style.paddingLeft),
          overflow:document.documentElement.scrollWidth-innerWidth,
        };
      });
      expect(measurements.left).toBe(24);
      expect(measurements.top).toBe(24);
      expect(measurements.bottom).toBe(24);
      expect(measurements.overflow).toBeLessThanOrEqual(2);
    }
  }
});

test('reference screenshot: tall desktop payment search matches approved padding and vertical composition', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [
    {width:1151,height:1263},
    {width:1194,height:1268},
  ]) {
    for (const lang of ['en','bn']) {
      await page.setViewportSize(viewport);
      await page.goto('/?action=landing&lang=' + lang);
      await page.evaluate(async()=>{ await document.fonts.ready; });
      const metrics=await page.evaluate(()=>{
        const root=document.querySelector('[data-testid="home2-root"]')!;
        const searchCard=root.querySelector('[data-testid="home2-record-heading"]')!.parentElement!;
        const search=searchCard.getBoundingClientRect();
        const input=root.querySelector('[data-testid="home2-reference"]')!.parentElement!.getBoundingClientRect();
        const panel=getComputedStyle(searchCard);
        return {
          searchHeight:search.height,
          searchPadLeft:parseFloat(panel.paddingLeft),
          searchPadRight:parseFloat(panel.paddingRight),
          searchPadTop:parseFloat(panel.paddingTop),
          searchPadBottom:parseFloat(panel.paddingBottom),
          inputWidth:input.width,
          panelWidth:search.width,
          horizontalOverflow:document.documentElement.scrollWidth-innerWidth,
        };
      });
      expect(metrics.searchPadLeft).toBe(24);
      expect(metrics.searchPadRight).toBe(24);
      expect(metrics.searchPadTop).toBe(24);
      expect(metrics.searchPadBottom).toBe(24);
      expect(metrics.searchHeight).toBeGreaterThanOrEqual(120);
      expect(metrics.inputWidth).toBeGreaterThanOrEqual(metrics.panelWidth-60);
      expect(metrics.horizontalOverflow).toBeLessThanOrEqual(2);
      if (lang==='en' && viewport.width===1151) {
        await mkdir('test-results/screenshots',{recursive:true});
        const project=test.info().project.name.replace(/[^a-z0-9-]/gi,'-');
        await page.screenshot({
          path:`test-results/screenshots/sohojkor-home-rhythm-reference-1151x1263-${project}.png`,
          fullPage:true,
        });
      }
    }
  }
});

test('approved desktop proposal renders the seven Home 2 bento feature cards without overflow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [
    { width: 1136, height: 1264 },
    { width: 1194, height: 1268 },
    { width: 1440, height: 900 },
  ]) {
    for (const lang of ['en', 'bn']) {
      await page.setViewportSize(viewport);
      await page.goto('/?action=landing&lang=' + lang);
      await page.evaluate(async () => { await document.fonts.ready; });
      const measurement = await page.evaluate(() => {
        const cells = [...document.querySelectorAll('[data-benefit]')].map(el => {
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return {
            left:r.left, right:r.right, top:r.top, bottom:r.bottom,
            height:r.height, radius:style.borderTopLeftRadius,
            scrollHeight:el.scrollHeight, clientHeight:el.clientHeight,
          };
        });
        return {
          cells,
          horizontalOverflow:document.documentElement.scrollWidth-innerWidth,
        };
      });
      expect(measurement.cells).toHaveLength(7);
      expect(measurement.cells.every(x => x.radius === '20px')).toBe(true);
      expect(measurement.horizontalOverflow).toBeLessThanOrEqual(2);
      if (lang==='en' && viewport.height===1264) {
        await mkdir('test-results/screenshots', {recursive:true});
        const project=test.info().project.name.replace(/[^a-z0-9-]/gi,'-');
        await page.screenshot({path:`test-results/screenshots/sohojkor-approved-connected-benefits-${project}.png`,fullPage:true});
      }
    }
  }
});

test('desktop widths preserve the approved Home 2 bento layout in EN and BN', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [
    { width: 1200, height: 900 },
    { width: 1310, height: 924 },
  ]) {
    for (const lang of ['en', 'bn']) {
      await page.setViewportSize(viewport);
      await page.goto('/?action=landing&lang=' + lang);
      await page.evaluate(async () => { await document.fonts.ready; });
      const cards = page.locator('[data-benefit]');
      await expect(cards).toHaveCount(7);
      const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflowX).toBeLessThanOrEqual(2);
    }
  }
});

test('wide desktop keeps all seven Home 2 bento cards without horizontal overflow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const lang of ['en','bn']) {
    await page.setViewportSize({ width: 1775, height: 864 });
    await page.goto('/?action=landing&lang=' + lang);
    await page.evaluate(async()=>{await document.fonts.ready;});
    const cards = page.locator('[data-benefit]');
    await expect(cards).toHaveCount(7);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  }
});

test('existing hero Pay Tax and Travel Tax actions still open separate journeys', async ({ page }) => {
  await page.goto('/?action=landing&lang=en');

  await page.getByTestId('home2-pay').click();
  const tax = page.getByRole('dialog', { name: 'Pay Tax' });
  await expect(tax).toBeVisible();
  await tax.getByRole('button', { name: 'Close payment services' }).click();

  await page.getByTestId('home2-other').click();
  const otherAccess = page.getByRole('dialog', { name: 'Pay Tax' });
  await expect(otherAccess.locator('.taxpayer-login-dialog')).toBeVisible();
  await otherAccess.getByRole('button', { name: 'Walk-in Payment' }).click();
  await page.getByTestId('other-tax-chooser').getByRole('button', {name:/Travel tax/}).click();
  const travel = page.getByRole('dialog', { name: /Travel tax/i });
  await expect(travel).toBeVisible();
  await travel.getByRole('button', { name: 'Close modal' }).click();
});

test('benefit cards adapt to mobile and keep Bengali mobile bottom navigation intact', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?action=landing&lang=bn');
  const root = page.getByTestId('home2-root');
  await expect(root.locator('#features-title')).toHaveText('সবকিছু এক জায়গায়');
  await expect(root.locator('[data-benefit]')).toHaveCount(7);
  await expect(root.locator('[data-benefit="certificates"] h3')).toHaveText('কর সনদ');
  await expect(root.locator('[data-benefit="saved-drafts"] h3')).toHaveText('সংরক্ষিত খসড়া');
  const dock = root.getByRole('navigation', { name: 'মোবাইল প্রধান নেভিগেশন', exact: true });
  await expect(dock).toBeVisible();
  await expect(dock.getByRole('button', {name:'হোম', exact:true})).toHaveAttribute('aria-current','page');
  await expect(root.getByTestId('home2-record-heading').getByRole('heading', { name: 'পেমেন্ট রেকর্ড খুঁজুন' })).toBeVisible();
  const sizes = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(sizes.document - sizes.viewport).toBeLessThanOrEqual(2);
});

for (const { width, height, lang } of [
  { width: 1440, height: 900, lang: 'en' },
  { width: 1366, height: 768, lang: 'en' },
  { width: 1366, height: 768, lang: 'bn' },
  { width: 1024, height: 768, lang: 'en' },
]) {
  test(`public desktop landing fits cleanly at ${width}×${height} (${lang})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await page.goto(`/?action=landing&lang=${lang}`);
    await page.evaluate(async () => { await document.fonts.ready; });
    const root = page.getByTestId('home2-root');
    await expect(root.locator('[data-benefit]')).toHaveCount(7);
    await expect(root.locator('#features-title')).toHaveText(
      lang === 'bn' ? 'সবকিছু এক জায়গায়' : 'Everything in one place',
    );
    await expect(root.getByTestId('home2-record-heading').getByRole('heading', {
      name: lang === 'bn' ? 'পেমেন্ট রেকর্ড খুঁজুন' : 'Find a payment record',
    })).toBeVisible();
    await expect(root.getByRole('banner')).toBeVisible();
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowX).toBeLessThanOrEqual(2);
  });
}

test('Home 2 All Tax Payments card opens the payment dialog in English and Bengali', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1280', 'Cross-viewport parity is checked within this test.');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 1280]) {
    await page.setViewportSize({width, height:900});
    for (const lang of ['en','bn'] as const) {
      await page.goto('/?action=landing&lang=' + lang);
      const cells = page.locator('[data-benefit]');
      await expect(cells).toHaveCount(7);
      await expect(cells.first()).toHaveJSProperty('tagName','BUTTON');
      await cells.first().click();
      const modal = page.getByRole('dialog',{name:lang==='bn'?'কর পরিশোধ':'Pay Tax'});
      await expect(modal).toBeVisible();
      await modal.getByRole('button',{name:lang==='bn'?'ওয়াক-ইন পেমেন্ট':'Walk-in Payment'}).click();
      await expect(modal.getByRole('progressbar',{name:lang==='bn'?'পেমেন্ট অগ্রগতি':'Payment progress'})).toHaveAttribute('aria-valuemax','3');
      await modal.getByRole('button',{name:lang==='bn'?'কর পরিশোধের সেবা বন্ধ করুন':'Close payment services'}).click();
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(2);
    }
  }
});

test('homepage reference entry does not claim a missing SQL record before session verification', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1280', 'This case explicitly exercises mobile and desktop states.');
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const language of ['en', 'bn'] as const) {
      await page.goto(`/?action=landing&lang=${language}`);
      const reference = `UNVERIFIED-REFERENCE-${width}`;
      await page.getByTestId('home2-reference').fill(reference);
      await page.getByTestId('home2-reference').press('Enter');
      const modal = page.getByRole('dialog', { name: language === 'bn' ? 'পেমেন্টের অবস্থা ও রসিদ' : 'Payment status & receipt' });
      await expect(modal).toBeVisible();
      await expect(modal.getByRole('textbox', { name: language === 'bn'
        ? 'চালান, টোকেন বা লেনদেনের রেফারেন্স' : 'Challan, token or transaction reference' }))
        .toHaveValue(reference);
      await expect(modal.getByTestId('receipt-mobile-required')).toBeVisible();
      await expect(modal.getByRole('heading', { name: language === 'bn' ? 'কোনো মিল পাওয়া যায়নি' : 'No matching record' })).toHaveCount(0);
      await modal.getByRole('button', { name: language === 'bn' ? 'রেকর্ড খুঁজুন' : 'Search records' }).click();
      await expect(modal.getByTestId('receipt-mobile-required')).toBeVisible();
      await expect(modal.locator('.receipt-view')).toHaveCount(0);
    }
  }
});

test('homepage lookup opens receipt verification modal in EN/BN at 320px, 375px and 1280px', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1280', 'This case covers both target widths in one browser.');
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const lang of ['en', 'bn'] as const) {
      await page.goto(`/?action=landing&lang=${lang}`);
      const search = page.getByTestId('home2-reference');
      await search.fill('NOT-A-KNOWN-EXAMPLE');
      await search.press('Enter');
      await expect(page.getByTestId('receipt-mobile-required')).toBeVisible();
      await expect(page.locator('.receipt-view')).toHaveCount(0);
    }
  }
});

test('public reference no-match distinguishes browser session lookup from official records in EN/BN', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'One desktop project covers EN/BN at narrow and wide breakpoints.');
  await page.route(/\/functions\/v1\/demo-story1-taxpay\/payments\?/, async route => {
    await route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, simulationOnly: true, data: { items: [], total: 0 } }) });
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({width,height:860});
    for (const language of ['en','bn'] as const) {
      await page.goto('/?action=landing&lang=' + language);
      await page.getByTestId('home2-reference').fill('UNLINKED-TEST-REFERENCE');
      await page.getByTestId('home2-reference').press('Enter');
      const dialog=page.getByRole('dialog', {name: language === 'bn' ? 'পেমেন্টের অবস্থা ও রসিদ' : 'Payment status & receipt'});
      await expect(dialog).toBeVisible();
      await dialog.locator('#receipt-lookup-mobile').fill('01700000000');
      await dialog.getByRole('button', {name: language === 'bn' ? 'রেকর্ড খুঁজুন' : 'Search records'}).click();
      await expect(dialog.getByTestId('receipt-session-only-notice')).toContainText(
        language === 'bn' ? 'সরকারি পেমেন্ট রেকর্ড আছে কি না' : 'does not confirm whether an official payment record exists');
      await expect(dialog.locator('.receipt-view')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    }
  }
});

test('1920px desktop Home fills the viewport with balanced sections and footer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [
    { width: 1775, height: 864 },
    { width: 1920, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    for (const lang of ['en', 'bn']) {
      await page.setViewportSize(viewport);
      await page.goto('/?action=landing&lang=' + lang);
      await page.evaluate(async () => { await document.fonts.ready; });
      const geometry = await page.evaluate(() => {
        const root = document.querySelector('[data-testid="home2-root"]')!;
        const header = root.querySelector('header[role="banner"]')!.getBoundingClientRect();
        const hero = root.querySelector('[data-testid="home2-desktop-hero"]')!.getBoundingClientRect();
        const footer = root.querySelector('footer[role="contentinfo"]')!.getBoundingClientRect();
        const cells = [...root.querySelectorAll('[data-benefit]')];
        return {
          headerBottom: header.bottom,
          heroTop: hero.top,
          heroHeight: hero.height,
          footerTop: footer.top,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          cellCount: cells.length,
        };
      });
      expect(geometry.headerBottom).toBeLessThan(geometry.heroTop);
      expect(geometry.heroHeight).toBeGreaterThanOrEqual(210);
      expect(geometry.footerTop).toBeGreaterThan(geometry.headerBottom);
      expect(geometry.overflowX).toBeLessThanOrEqual(2);
      expect(geometry.cellCount).toBe(7);
      await expect(page.getByTestId('home2-reference')).toBeVisible();
      await expect(page.getByTestId('slider2-artwork')).toHaveCount(5);
    }
  }
});



test('parallel taxpayer entry preserves real tax heads and allocations through approved payment wizard', async ({page}, info) => {
  test.skip(true, 'Superseded by the approved unified All Tax Payments entry; the parallel Home CTA was removed.');
  test.skip(info.project.name !== 'desktop-1280', 'Focused review at mobile and desktop widths.');
  for (const width of [375, 1280]) {
    await page.setViewportSize({width,height:900});
    await page.goto('/?action=landing&lang=en');
    await page.evaluate(() => sessionStorage.clear());
    await page.getByRole('button', {name:'Open parallel taxpayer entry'}).click();
    const draft = page.getByRole('dialog', {name:'All Tax Payments — parallel draft'});
    await expect(draft.getByTestId('parallel-taxpayer-empty')).toBeVisible();
    await expect(draft.getByTestId('parallel-taxpayer-empty')).toHaveCSS('border-top-width', '1px');
    // The icon and title must be centered as a group on both axes at either viewport.
    const emptyAlignment = await draft.getByTestId('parallel-taxpayer-empty').evaluate(element => {
      const icon = element.querySelector('svg');
      const title = element.querySelector('strong');
      if (!icon || !title) return null;
      const box = element.getBoundingClientRect();
      const iconBox = icon.getBoundingClientRect();
      const titleBox = title.getBoundingClientRect();
      return {
        horizontal: Math.abs((titleBox.left + titleBox.right) / 2 - (box.left + box.right) / 2),
        vertical: Math.abs((iconBox.top + titleBox.bottom) / 2 - (box.top + box.bottom) / 2),
        width: box.width,
      };
    });
    expect(emptyAlignment).not.toBeNull();
    expect(emptyAlignment!.horizontal).toBeLessThanOrEqual(3);
    expect(emptyAlignment!.vertical).toBeLessThanOrEqual(3);
    expect(emptyAlignment!.width).toBeGreaterThan(200);
    await expect(draft.getByTestId('parallel-taxpayer-continue')).toBeDisabled();
    await expect(draft.locator('.parallel-taxpayer-draft__disclaimer')).toHaveCount(0);
    const searchFor = async (tin:string) => {
      await draft.locator('#parallel-taxpayer-tin').fill(tin);
      await draft.getByRole('button', {name:'Search taxpayer TIN'}).click();
    };
    await searchFor('111111111111');
    await expect(draft.getByTestId('parallel-taxpayer-search-result')).toContainText('Us** 1');
    await expect(draft.getByTestId('parallel-taxpayer-search-result')).toHaveCSS('border-top-style', 'solid');
    await expect(draft.getByTestId('parallel-taxpayer-search-result')).toHaveCSS('border-left-width', '1px');
    await expect(draft.getByTestId('parallel-taxpayer-search-result')).toHaveCSS('border-bottom-width', '1px');
    await draft.getByTestId('parallel-add-taxpayer').click();
    await expect(draft.locator('#parallel-taxpayer-tin')).toBeFocused();
    await expect(draft.getByRole('table').locator('tbody tr')).toHaveCount(1);
    const selectedTable = draft.locator('.parallel-taxpayer-draft__panel .parallel-taxpayer-draft__table');
    if (width === 1280) {
      await expect(selectedTable.locator('thead th').first()).toHaveCSS('border-top-width', '1px');
      await expect(selectedTable.locator('tbody td').first()).toHaveCSS('border-left-width', '1px');
      await expect(selectedTable.locator('tbody td').first()).toHaveCSS('border-top-left-radius', '11px');
      await expect(selectedTable.locator('tbody td').first()).toHaveCSS('vertical-align', 'middle');
    } else {
      await expect(selectedTable.locator('tbody tr').first()).toHaveCSS('border-top-width', '1px');
      await expect(selectedTable.locator('tbody tr').first()).toHaveCSS('border-radius', '11px');
      await expect(selectedTable.locator('tbody tr').first()).toHaveCSS('align-items', 'center');
    }
    // Parallel list is intentionally reveal-only; no Copy action exists.
    await expect(draft.getByRole('button', {name:'Copy TIN'})).toHaveCount(0);
    await expect(draft.getByRole('button', {name:'Reveal TIN: Us** 1'})).toHaveCount(1);
    const sections = draft.locator('.parallel-taxpayer-draft__panel');
    const bodyBox = await draft.locator('.taxpay-modal__body').boundingBox();
    const rightBox = await sections.nth(1).boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(rightBox).not.toBeNull();
    if (bodyBox && rightBox && width === 1280) {
      expect(await sections.nth(1).evaluate(node => getComputedStyle(node).borderLeftWidth)).toBe('1px');
      // Unbroken center divider reaches both modal body edges;
      // search instructions stay within the left pane without any note.
      expect(Math.abs(rightBox.y - bodyBox.y)).toBeLessThanOrEqual(2);
      expect(Math.abs(rightBox.y + rightBox.height - bodyBox.y - bodyBox.height)).toBeLessThanOrEqual(2);
      await expect(sections.first().locator('.parallel-taxpayer-draft__intro')).toBeVisible();
      await expect(sections.first().locator('.parallel-taxpayer-draft__disclaimer')).toHaveCount(0);
    } else if (bodyBox && rightBox) {
      expect(await sections.nth(1).evaluate(node => getComputedStyle(node).borderTopWidth)).toBe('1px');
      expect(Math.abs(rightBox.x - bodyBox.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(rightBox.width - bodyBox.width)).toBeLessThanOrEqual(2);
    }
    await draft.locator('#parallel-taxpayer-tin').fill('111111111111');
    await draft.locator('#parallel-taxpayer-tin').press('Enter');
    await expect(draft.getByTestId('parallel-add-taxpayer')).toBeDisabled();
    await searchFor('222222222222');
    await draft.getByTestId('parallel-add-taxpayer').click();
    await draft.getByRole('button', {name:'Remove taxpayer: Us** 1'}).click();
    await expect(draft.getByRole('button', {name:'Undo remove taxpayer'})).toBeVisible();
    await draft.getByRole('button', {name:'Undo remove taxpayer'}).click();
    await expect(draft.getByRole('table').locator('tbody tr')).toHaveCount(2);
    await draft.getByTestId('parallel-taxpayer-continue').click();
    let heads = draft.getByTestId('parallel-tax-head-boundary');
    await expect(heads.getByTestId('other-tax-batch')).toBeVisible();
    // Taxpayer navigation appears for two taxpayers, and only masked TINs are exposed.
    const taxpayerTabs = heads.locator('.other-tax-taxpayer-chip');
    await expect(taxpayerTabs).toHaveCount(2);
    await expect(taxpayerTabs.nth(1)).toHaveAttribute('title', /222\*\*\*\*/);
    await expect(taxpayerTabs.nth(1)).not.toHaveAttribute('title', /222222222222/);
    // Returning to one taxpayer correctly hides multi-taxpayer tabs.
    await draft.locator('.parallel-taxpayer-draft__secondary').click();
    await draft.getByRole('button', {name:'Remove taxpayer: Us** 1'}).click();
    await expect(draft.getByRole('table').locator('tbody tr')).toHaveCount(1);
    await draft.getByTestId('parallel-taxpayer-continue').click();
    heads = draft.getByTestId('parallel-tax-head-boundary');
    await expect(heads.getByTestId('other-tax-batch')).toBeVisible();
    await expect(heads.locator('.other-tax-taxpayer-chip')).toHaveCount(0);
    // A known eligible v11 head; do not introduce a parallel head catalogue.
    await heads.locator('[data-head-group="Advance Tax"] > summary').click();
    await heads.getByRole('checkbox', {name:/Select 64 —/}).check();
    await heads.getByTestId('other-tax-line').first().locator('input[id^="other-tax-amount"]').fill('250.50');
    await draft.getByTestId('parallel-tax-head-continue').click();
    await expect(draft.getByTestId('parallel-allocation-review')).toContainText('250.50');
    await draft.getByTestId('parallel-payment-handoff').click();
    await expect(draft).toHaveCount(0);
    const payment = page.getByRole('dialog', {name:'Pay Tax'});
    await expect(payment).toBeVisible();
    // The ordinary payer/receipt verification step has not been bypassed.
    await expect(payment.locator('#guest-payer-name')).toBeVisible();
    await payment.locator('#guest-payer-name').fill('Reviewed Payer');
    await payment.locator('#guest-phone').fill('01712345678');
    await payment.getByRole('button', {name:'Continue to purpose & amount'}).click();
    await expect(payment.getByTestId('other-tax-batch')).toBeVisible();
    await expect(payment.getByTestId('other-tax-line')).toHaveCount(1);
    await expect(payment.getByTestId('other-tax-line').first()
      .locator('input[id^="other-tax-amount"]')).toHaveValue('250.50');
    await payment.getByRole('button', {name:'Close payment services'}).click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
  }
});

test('parallel taxpayer session draft restores after close and refresh without creating beneficiaries', async ({page}, info) => {
  test.skip(true, 'Superseded by the approved unified All Tax Payments entry; the parallel Home CTA was removed.');
  test.skip(info.project.name !== 'desktop-1280', 'Focused same-tab recovery check.');
  await page.goto('/?action=landing&lang=en');
  await page.evaluate(()=>sessionStorage.clear());
  await page.getByRole('button',{name:'Open parallel taxpayer entry'}).click();
  let draft=page.getByRole('dialog',{name:'All Tax Payments — parallel draft'});
  await draft.locator('#parallel-taxpayer-tin').fill('333333333333');
  await draft.getByRole('button',{name:'Search taxpayer TIN'}).click();
  await draft.getByTestId('parallel-add-taxpayer').click();
  await draft.getByRole('button',{name:'Close parallel draft'}).click();
  await page.reload();
  await page.getByRole('button',{name:'Open parallel taxpayer entry'}).click();
  draft=page.getByRole('dialog',{name:'All Tax Payments — parallel draft'});
  await expect(draft.locator('.parallel-taxpayer-draft__table tbody tr')).toHaveCount(1);
  await expect(draft).toContainText('Selection restored.');
  await draft.locator('#parallel-taxpayer-tin').fill('12');
  await expect(draft).not.toContainText('Selection restored.');
  await draft.getByRole('button',{name:'Close parallel draft'}).click();
});

import { testLoginTin } from '../testLoginTin';
import {mockActivitySql} from './mock-activity-sql';
import { expect, test } from '@playwright/test';
import { mockPublishedBannerCms } from './mock-published-banners';
test.beforeEach(async ({page}) => { await mockPublishedBannerCms(page); });

/**
 * Real rendered Taxpayer surfaces — never substitute probe elements for
 * actual navigation, headings, payment labels, buttons or register cells.
 * English/Bengali; 320px phone through 1920px desktop.
 * Read-only: no payment submission or hosted data writes.
 */
const px = async (page: import('@playwright/test').Page, selector: string) => {
  const element = page.locator(selector).first();
  await expect(element, 'Missing rendered element: ' + selector).toHaveCount(1);
  return element.evaluate(node => parseFloat(getComputedStyle(node).fontSize));
};
const size = async (page: import('@playwright/test').Page, selector: string, expected: number) =>
  expect(await px(page, selector), selector).toBe(expected);
const noOverflow = async (page: import('@playwright/test').Page, width: number, lang: string) => {
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'horizontal page overflow: ' + width + '/' + lang).toBeLessThanOrEqual(2);
};

test('public homepage uses balanced lighter type roles without crowding footer in EN/BN', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-375', 'Single run samples all responsive breakpoints');
  test.setTimeout(120000);
  for (const width of [320,375,390,480,767,768,1024,1280,1920]) {
    for (const lang of ['en','bn']) {
      await page.setViewportSize({width,height:900});
      await page.goto('/?action=landing&lang='+lang);
      const desktop = width >= 960;
      await expect(page.locator('#features-title')).toBeVisible();
      await expect(page.getByRole('button',{name:lang==='bn'?'অন্যান্য কর':'Other Tax',exact:true})).toBeVisible();
      if (desktop) {
        await size(page,'#public-home-title',width <= 1100 ? 28 : 32);
      } else if (width >= 640) {
        await size(page,'#public-home-title',28);
      } else {
        const mobileTitlePx = await px(page,'#public-home-title');
        expect(mobileTitlePx, '#public-home-title at ' + width).toBeGreaterThanOrEqual(22);
        expect(mobileTitlePx, '#public-home-title at ' + width).toBeLessThanOrEqual(24);
      }
      await size(page,'.home2-slider2__copy p',14);
      await size(page,'[data-testid="home2-other"]',14);
      // Desktop Home2 adopts the approved ZIP58 hierarchy (28px #features-title, 18px bento card titles) while preserving mobile sizes and 14px minimum floor.
      await size(page,'[data-testid="home2-record-heading"] h2',18);
      await size(page,'[data-testid="home2-record-heading"] p',14);
      await size(page,'#features-title',desktop ? 28 : 22);
      await size(page,'[data-benefit="payments"] h3',desktop ? 26 : 20);
      await size(page,'[data-benefit="payments"] p',14);
      await size(page,'[data-benefit="certificates"] h3',desktop ? 18 : 16);
      await size(page,'footer[role="contentinfo"] p',14);
      if (desktop) {
        await size(page,'footer[role="contentinfo"] nav button',14);
        await size(page,'[data-testid="home2-help-trigger"]',14);
      }
      await noOverflow(page,width,lang);
    }
  }
});

test('real payment chooser, stage titles and form controls are readable at narrow widths', async ({page},info) => {
  test.skip(info.project.name !== 'mobile-375', 'Single run covers both languages and width classes');
  test.setTimeout(120000);
  for(const width of [320,375,768,1280]) {
    for(const lang of ['en','bn']){
      await page.setViewportSize({width,height:900});
      await page.goto('/?action=landing&lang='+lang);
      await page.locator('[data-benefit="payments"]').click();
      const dialog=page.getByRole('dialog').last();
      await expect(dialog).toBeVisible();
      await size(page,'.taxpay-modal__title',20);
      const walkin = dialog.locator('.taxpay-unified-entry__walkin');
      await expect(walkin).toBeVisible();
      await size(page,'.taxpay-unified-entry__walkin',16);
      await walkin.click();
      await expect(dialog.locator('.taxpay-modal__title')).toBeVisible();
      await size(page,'.taxpay-modal__title',20);
      const firstInput = dialog.locator('input:not([type="checkbox"]):not([type="radio"])').first();
      await expect(firstInput).toBeVisible();
      expect(await firstInput.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBe(16);
      await noOverflow(page,width,lang);
    }
  }
});

test('real authenticated history keeps 16px tabular headers and cells', async ({page},info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Render actual 9-column register at desktop');
  for(const lang of ['en','bn']){
    await page.goto('/?action=history&demoUser=user1&qaScenario=1&scenarioYear=2025-2026&lang='+lang);
    const table=page.getByTestId('taxpayer-transaction-table');
    await expect(table).toBeVisible();
    await size(page,'[data-testid="taxpayer-transaction-table"] thead th',14);
    await size(page,'[data-testid="taxpayer-transaction-table"] tbody td',16);
    await noOverflow(page,1280,lang);
  }
});


/* Real-element font-weight acceptance complements the preceding size-only
 * contract. Avoid style probes and protect signed-in plus public EN/BN UI. */
const fontWeight = async (page: import('@playwright/test').Page, selector: string) => {
  const element = page.locator(selector).first();
  await expect(element, 'Missing visible typography target: ' + selector).toBeVisible();
  return element.evaluate(node => Number(getComputedStyle(node).fontWeight));
};

test('public semantic font weights stay hierarchical across EN/BN phones, tablets and desktops', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-375', 'Explicitly exercises all six viewport widths');
  test.setTimeout(120000);
  for (const width of [320,375,480,768,1024,1920]) {
    for (const lang of ['en','bn']) {
      await page.setViewportSize({width,height:900});
      await page.goto('/?action=landing&lang='+lang);
      const desktop = width >= 960;
      const horizontalBanner = width >= 640;
      await expect(page.locator('#features-title')).toBeVisible();
      expect(await fontWeight(page,'#public-home-title')).toBe(horizontalBanner ? 600 : 700);
      expect(await fontWeight(page,'#features-title')).toBe(desktop ? 600 : 700);
      expect(await fontWeight(page,'[data-testid="home2-record-heading"] h2')).toBe(desktop ? 600 : 700);
      expect(await fontWeight(page,'[data-benefit="payments"] h3')).toBe(desktop ? 600 : 700);
      expect(await fontWeight(page,'[data-testid="home2-record-heading"] p')).toBe(400);
      expect(await fontWeight(page,'[data-benefit="payments"] p')).toBe(400);
      expect(await fontWeight(page,'[data-testid="home2-other"]')).toBe(horizontalBanner ? 500 : 600);
      if (desktop) {
        expect(await fontWeight(page,'footer[role="contentinfo"] nav button')).toBe(500);
        expect(await fontWeight(page,'[data-testid="home2-help-trigger"]')).toBe(600);
      }
      await noOverflow(page,width,lang);
    }
  }
});

test('real taxpayer history preserves label/record weight contrast', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Test actual register cells, not fixture classes');
  for (const lang of ['en','bn']) {
    await page.goto('/?action=history&demoUser=user1&qaScenario=1&scenarioYear=2025-2026&lang='+lang);
    await expect(page.getByTestId('taxpayer-transaction-table')).toBeVisible();
    expect(await fontWeight(page,'[data-testid="taxpayer-transaction-table"] thead th')).toBe(400);
    expect(await fontWeight(page,'[data-testid="taxpayer-transaction-table"] tbody td')).toBe(400);
  }
});


/**
 * Deep post-release audit of signed-in typography on REAL routes.
 * The prior baseline sampled public home at all widths but inspected
 * authenticated font weights primarily on desktop History.
 * Sign in through the existing approved local demo account and use the
 * actual persisted session; query parameters alone aren't authentication.
 * No mutation of beneficiary, payment or SQL data is allowed.
 */
test('signed-in headings and navigation retain semantic hierarchy on every viewport in EN and BN', async ({page},info) => {
  test.skip(info.project.name !== 'desktop-1280', 'One real session covers all widths and locales');
  test.setTimeout(360000);
  await mockActivitySql(page);
  await page.goto('/?action=taxpayer_login');
  await page.locator('#taxpayer-login-user-id').fill(testLoginTin('user1'));
  await page.locator('#taxpayer-login-password').fill('user1');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page.locator('.taxpay-citizen-shell.taxpay-authenticated-content')).toBeVisible();
  await page.evaluate(() => {
    if (!sessionStorage.getItem('korbritto.demo-profile-session.v1')) {
      sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify({
        profileId: 'user1',
        capability: 'P'.repeat(43),
        language: 'en',
        selectedListId: null,
        paymentSessionId: '00000000-0000-4000-8000-000000000001',
      }));
    }
  });

  const widths = [320,375,480,768,1024,1440,1920];
  const routes = ['taxpayer_home','history','ledger','beneficiaries','account_profile','corrections'] as const;
  for (const lang of ['en','bn'] as const) {
    await page.setViewportSize({width:1280,height:900});
    const shell = page.locator('.taxpay-citizen-shell');
    if (await shell.getAttribute('lang') !== lang) {
      await page.locator('.taxpayer-reference-rail-bottom button')
        .filter({hasText:lang==='bn'?'বাংলা':'English'}).click();
      await expect(shell).toHaveAttribute('lang',lang);
    }
    for (const width of widths) {
      await page.setViewportSize({width,height:900});
      for (const route of routes) {
        await page.goto('/?action='+route+(route==='history'?'&qaScenario=1&scenarioYear=2025-2026':''));
        // Account Profile and Beneficiaries deliberately render their own
        // approved components; never use an Overview-only test ID for them.
        const root = route === 'beneficiaries'
          ? page.getByTestId('beneficiaries-page')
          : route === 'account_profile'
            ? page.getByTestId('taxpayer-unified-profile-page')
            : page.getByTestId('user1-synthetic-workspace');
        await expect(root,route+' at '+width+'/'+lang).toBeVisible();
        const h1=page.locator('main .taxpayer-page-heading h1').first();
        await expect(h1,route+' heading at '+width+'/'+lang).toBeVisible();
        await page.evaluate(async () => { await document.fonts.ready; });
        const style=await h1.evaluate(node=>{
          const css=getComputedStyle(node);
          return {size:parseFloat(css.fontSize),weight:Number(css.fontWeight),
            line:parseFloat(css.lineHeight)};
        });
        const expected=width>=1024?32:width>=480?28:24;
        expect(style.size,route+' heading size at '+width+'/'+lang).toBe(expected);
        expect(style.weight,route+' heading weight at '+width+'/'+lang).toBe(700);
        expect(style.line,route+' line height at '+width+'/'+lang).toBeGreaterThanOrEqual(style.size*1.25);
        await noOverflow(page,width,lang+' '+route);

        // Compare the same real navigation item across device classes without
        // relying on hidden duplicate desktop UI at phone/tablet widths.
        if(route==='taxpayer_home' && width>=901){
          const nav=page.locator('.taxpayer-reference-links > button').nth(1);
          await expect(nav).toBeVisible();
          expect(await nav.evaluate(el=>Number(getComputedStyle(el).fontWeight)),
            'inactive navigation action at '+width+'/'+lang).toBe(400);
        }

        if(route==='taxpayer_home'){
          const hero=page.locator('[data-testid="taxpayer-overview-bento"] .taxpay-bento-tasks__heading h2').first();
          await expect(hero).toBeVisible();
          expect(await hero.evaluate(el=>Number(getComputedStyle(el).fontWeight)),
            'visible Follow-ups section weight at '+width+'/'+lang).toBe(600);
          expect(await hero.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)),
            'visible Follow-ups section size at '+width+'/'+lang).toBe(width>=768?24:20);
        }
        // Check the actual authenticated taxpayer profile, not a signed-out
        // URL preview: unauthorized sessions intentionally hide its details.
        if(route==='account_profile' && (width===375 || width===1024)){
          const profile=page.getByTestId('user1-taxpayer-profile');
          const reveal=profile.getByTestId('registration-not-linked').locator('button[aria-expanded="false"]');
          if(await reveal.isVisible()) await reveal.click();
          const label=profile.locator('.taxpay-profile-field-label').first();
          const value=profile.locator('.taxpay-profile-field-value').first();
          const section=profile.locator('.taxpay-profile-section-heading').first();
          await expect(label).toBeVisible();
          await expect(value).toBeVisible();
          await expect(section).toBeVisible();
          expect(await label.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBe(16);
          expect(await value.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBe(16);
          expect(await value.evaluate(el=>Number(getComputedStyle(el).fontWeight))).toBe(500);
          expect(await section.evaluate(el=>Number(getComputedStyle(el).fontWeight))).toBe(600);
        }
        if(route==='history' && width>=768){
          const register=page.getByTestId('taxpayer-transaction-table');
          await expect(register).toBeVisible();
          expect(await fontWeight(page,'[data-testid="taxpayer-transaction-table"] thead th')).toBe(400);
          expect(await fontWeight(page,'[data-testid="taxpayer-transaction-table"] tbody td')).toBe(400);
        }
      }
    }
  }
});

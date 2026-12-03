import { mockPublishedBannerCms } from './mock-published-banners';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('public hero opens payment while standalone receipt search stays accessible',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/?action=landing');
 await expect(page.locator('[data-banner-service="intro"] .public-guest-action')).toHaveCount(2);
 await expect(page.locator('[data-banner-service="intro"]').getByRole('button', {name: /^(?:Other Tax|অন্যান্য কর)$/})).toBeVisible();
 await expect(page.getByRole('searchbox',{name:'Search payment records by reference'})).toBeVisible();
 await expect(page.getByRole('dialog',{name:'Payment status & receipt'})).toHaveCount(0);
 await expect(page.locator('[data-banner-service="intro"] .public-hero-carousel__image-layer[data-visible="true"] .public-information-hero__image')).toBeVisible();
 await expect(page.locator('.public-information-guide')).toHaveCount(0);
 if(page.viewportSize()!.width<=900) await expect(page.getByRole('button',{name:'Pay — select payment type'})).toBeVisible();
 else await expect(page.getByRole('button',{name:'Pay — select payment type'})).toHaveCount(0);
 if(page.viewportSize()!.width<=900) await expect(page.locator('.citizen-pay')).toBeVisible();
 if(page.viewportSize()!.width>900) await expect(page.locator('.taxpay-public-mobile-navigation .citizen-header')).toBeHidden();
 await expect(page.locator('#public-how-it-works')).toBeHidden();
 await page.locator('.citizen-public-hero__actions').getByRole('button',{name:'Pay Income Tax',exact:true}).click();
 const payment=page.getByRole('dialog',{name:'Pay Tax'});
 await expect(payment.getByRole('button',{name:'Walk-in Payment'})).toBeVisible();
 await expect(payment.locator('[data-payer-relationship]')).toHaveCount(0);
 await payment.getByRole('button',{name:'Walk-in Payment'}).click();
 await expect(page).toHaveURL(/action=landing/);
 await expect(payment.getByRole('progressbar',{name:'Payment progress'})).toHaveAttribute('aria-valuemax','3');
 await expect(payment.getByTestId('unified-tin-input')).toBeVisible();
});

test('guest cannot directly open taxpayer ledger or account activity', async ({page}) => {
  await page.goto('/?action=ledger');
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Private taxpayer workspace'})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:/Illustrative Tax Ledger/})).toHaveCount(0);
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByRole('heading',{name:'Payment composition'})).toBeVisible();
});

test('logged-out and signed-in mobile headers share the approved white shell without exposing account routes',async({page},info)=>{
 test.skip(info.project.name==='desktop-1280','Mobile-only header parity');
 await page.setViewportSize({width:info.project.name==='mobile-320'?320:375,height:812});
 await page.goto('/?action=landing');
 const publicHeader=page.locator('.taxpay-public-mobile-navigation .citizen-header');
 await expect(publicHeader).toBeVisible();
 await expect(page.locator('.public-home-header')).toBeHidden();
 await expect(publicHeader.getByRole('button',{name:'Open menu'})).toBeVisible();
 await expect(publicHeader.getByRole('button',{name:'Notifications'})).toHaveCount(0);
 const guestDock=page.getByRole('navigation',{name:'Mobile primary navigation'});
 await expect(guestDock).toBeVisible();
 await expect(guestDock.locator('.citizen-bottom-nav__item')).toHaveCount(3);
 await expect(guestDock.getByRole('button',{name:'Help'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Chat support'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Pay — select payment type'})).toHaveClass(/citizen-pay--guest-floating/);
 const guestColor=await publicHeader.evaluate(el=>getComputedStyle(el).backgroundColor);
 const guestLogoBackground=await publicHeader.locator('.citizen-brand__wordmark').evaluate(el=>getComputedStyle(el).backgroundColor);
 await page.goto('/?action=taxpayer_home');
 const enter=page.getByRole('button',{name:'Explore taxpayer workspace'});
 await expect(enter.or(page.getByRole('heading',{name:'Overview',exact:true}))).toBeVisible();
 if(await enter.isVisible()) await enter.click();
 const taxpayerHeader=page.locator('.taxpay-taxpayer-reference .citizen-header');
 await expect(taxpayerHeader).toBeVisible();
 expect(guestColor).toBe(await taxpayerHeader.evaluate(el=>getComputedStyle(el).backgroundColor));
 expect(guestLogoBackground).toBe('rgba(0, 0, 0, 0)');
 await expect(taxpayerHeader.getByRole('button',{name:'Open menu'})).toBeVisible();
 await expect(taxpayerHeader.getByRole('button',{name:'Notifications'})).toBeVisible();
 await expect(page.getByRole('navigation',{name:'Mobile primary navigation'})).toBeVisible();
 await taxpayerHeader.getByRole('button',{name:'Open menu'}).click();
 const accountMenu=page.getByRole('dialog',{name:'Services & menu'});
 await expect(accountMenu.getByRole('button',{name:'Overview',exact:true})).toBeVisible();
});

test('public mobile menu uses the shared signed-in sheet without account-only items',async({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto('/?action=landing');
 await page.getByRole('button',{name:'Open menu'}).click();
 const nav=page.getByRole('dialog',{name:'Services & menu'});
 await expect(nav.getByRole('navigation',{name:'Services navigation'}).getByRole('button',{name:'Help'})).toBeVisible();
 await expect(nav.getByRole('button',{name:'Login'})).toBeVisible();
 await expect(nav.getByRole('button',{name:'Beneficiaries'})).toHaveCount(0);
 await expect(page.getByRole('combobox',{name:'Demo role'})).toHaveCount(0);
 await nav.getByRole('button',{name:'বাংলা'}).click();
 await expect(page.getByRole('dialog',{name:'সেবা ও মেনু'})).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.getByRole('dialog',{name:'সেবা ও মেনু'})).toHaveCount(0);
});

test('public information header and sections fit all requested widths',async({page},info)=>{
 test.skip(info.project.name!=='mobile-320','One runner covers the seven-width matrix');
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const width of [320,360,375,390,768,1024,1440]){
  await page.setViewportSize({width,height:812});
  await page.goto('/?action=landing');
  if(width<=900) {
    await expect(page.locator('.taxpay-public-mobile-navigation .citizen-header')).toBeVisible();
    await expect(page.getByRole('button',{name:'Sohojkor home'})).toBeVisible();
    await expect(page.locator('.public-home-header')).toBeHidden();
  } else {
    await expect(page.locator('.public-home-header')).toBeVisible();
    await expect(page.locator('.public-home-header').getByRole('img',{name:'সহজকর — আমার করেই গড়ব স্বদেশ',exact:true})).toBeVisible();
  }
  await expect(page.locator('#public-home-title')).toBeVisible();
  await expect(page.locator('.citizen-public-hero__actions').getByRole('link',{name:'Login'})).toHaveCount(0);
  const heroActions=page.locator('.public-hero-carousel__slide[data-banner-kind="intro"] .public-guest-actions').first();
  const pay=await heroActions.getByRole('button',{name:'Pay Income Tax',exact:true}).boundingBox();
  const travel=await heroActions.getByRole('button',{name:'Other Tax',exact:true}).boundingBox();
  const search=page.locator('.public-record-search');
  const searchBox=await search.boundingBox();
  const heroBox=await page.locator('.public-hero-carousel').boundingBox();
  expect(pay).not.toBeNull();
  expect(travel).not.toBeNull();
  expect(searchBox).not.toBeNull();
  expect(heroBox).not.toBeNull();
  expect(Math.abs(pay!.y-travel!.y),'both payment actions should share a row at '+width).toBeLessThan(2);
  expect(searchBox!.y,'receipt search must sit below the full banner at '+width).toBeGreaterThanOrEqual(heroBox!.y+heroBox!.height-2);
  await expect(search.getByRole('searchbox',{name:'Search payment records by reference'})).toBeVisible();
  const actionFit=await heroActions.evaluate(actions=>[...actions.querySelectorAll<HTMLButtonElement>('button')].every(button=>{
    const rect=button.getBoundingClientRect();
    const box=actions.getBoundingClientRect();
    return rect.left>=box.left-1 && rect.right<=box.right+1 && button.scrollWidth<=button.clientWidth+1;
  }));
  expect(actionFit,'both payment actions should fit their cells at '+width).toBe(true);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow,'horizontal overflow at '+width).toBeLessThanOrEqual(2);
  if(page.viewportSize()!.width<=900) await expect(page.locator('.citizen-pay')).toBeVisible();
 if(page.viewportSize()!.width>900) await expect(page.locator('.taxpay-public-mobile-navigation .citizen-header')).toBeHidden();
  if(width<=900){
    await page.getByRole('button',{name:'Open menu'}).click();
    await expect(page.getByRole('dialog',{name:'Services & menu'})).toBeVisible();
    await page.keyboard.press('Escape');
  }else{
    await expect(page.getByRole('navigation',{name:'Primary navigation'})).toHaveCount(0);
    await expect(page.locator('.public-home-header .public-home-login-link')).toBeVisible();
  }
 }
});

test('payment flow suppresses global pay and preserves bilingual step guidance',async({page})=>{
  await page.goto('/?action=travel');
  await expect(page.locator('.citizen-pay')).toHaveCount(0);
  await expect(page.getByText('Payment steps', { exact: false })).toBeVisible();
  await page.getByRole('button',{name:'বাংলা'}).click();
  await expect(page.getByText('পেমেন্টের ধাপ', { exact: false })).toBeVisible();
});

test('citizen navigation has no automated serious accessibility violations',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile navigation audit evaluated in 320/375 variants');
  await page.goto('/?action=landing');
  const results=await new AxeBuilder({page}).include('.taxpay-public-mobile-navigation .citizen-header').include('.public-information-hub').include('.public-footer').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  expect(results.violations).toEqual([]);
});


test('public guide remains reachable through the active desktop or mobile navigation',async({page})=>{
 await page.goto('/?action=landing');
 if(page.viewportSize()!.width<=900) {
   await page.getByRole('button',{name:'Open menu'}).click();
   await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'Help'}).click();
 } else {
   await page.getByRole('link',{name:'Sohojkor home',exact:true}).click();
    await page.getByTestId('home2-card-guide-action').click();
 }
 await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
 await expect(page.locator('.citizen-public-hero__actions').getByRole('link',{name:'Login'})).toHaveCount(0);
});

test('leaving an active payment through the logo confirms before discarding entered details', async ({page}) => {
  await page.goto('/?action=guest');
  await page.getByRole('radio', { name: 'My tax liability' }).check();
  await page.getByLabel('Taxpayer TIN').fill('123456789012');
  const prompt = page.waitForEvent('dialog');
  const clickHome = page.getByRole('button', { name: 'Sohojkor home' }).click();
  const dialog = await prompt;
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toContain('information entered so far will be lost');
  await dialog.dismiss();
  await clickHome;
  await expect(page.getByRole('heading', { name: 'Guest Income Tax Payment' })).toBeVisible();
  await expect(page.getByLabel('Taxpayer TIN')).toHaveValue('123456789012');

  const confirmExit = page.waitForEvent('dialog');
  const clickHomeAgain = page.getByRole('button', { name: 'Sohojkor home' }).click();
  await (await confirmExit).accept();
  await clickHomeAgain;
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
});


test('taxpayer persistent mobile navigation remains usable at six audited widths', async ({page},info) => {
  test.skip(info.project.name!=='mobile-320','Single runner captures the full viewport matrix');
  for (const width of [320,360,375,390,768,1280]) {
    await page.setViewportSize({width,height:812});
    await page.goto('/?action=taxpayer_home');
    // Re-entering the same history entry can retain its visual sample role.
    // A new entry remains gated; both paths must reach the same dashboard.
    const enterSample = page.getByRole('button',{name:'Explore taxpayer workspace'});
    await expect(enterSample.or(page.getByRole('heading',{name:'Overview',exact:true}))).toBeVisible();
    if (await enterSample.isVisible()) await enterSample.click();
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await page.screenshot({path:'test-results/screenshots/taxpayer-expanded-'+width+'.png',fullPage:false});
    const documentWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
    expect(documentWidth).toBeLessThanOrEqual(width+2);
    if(width<=900){
      const menu=page.locator('.citizen-mobile-menu-trigger');
      await expect(menu).toBeVisible();
      await menu.click();
      await expect(page.locator('#citizen-menu-dialog').getByRole('button',{name:'Travel Tax',exact:true})).toBeVisible();
      await page.locator('#citizen-menu-dialog').getByRole('button',{name:'Close'}).click();
    }else{
      await expect(page.getByRole('button',{name:'Pay Tax menu'})).toBeVisible();
    }
    if(width<=900) {
      const header=page.locator('.citizen-header');
      await page.evaluate(()=>window.scrollTo(0,450));
      await expect(header).not.toHaveClass(/citizen-header--hidden/);
      await expect(header).not.toHaveAttribute('inert','');
      await expect(header).toBeVisible();
      const bottomNav=page.locator('.citizen-bottom-nav');
      await expect(bottomNav).toBeVisible();
      for(const name of ['Overview','Activity','Tax Ledger']) await expect(bottomNav.getByRole('button',{name})).toBeVisible();
      await expect(page.locator('.citizen-corners')).toHaveCount(0);
      await page.screenshot({path:'test-results/screenshots/taxpayer-persistent-'+width+'.png',fullPage:false});
    } else {
      await expect(page.getByRole('complementary',{name:'Taxpayer desktop navigation'})).toBeVisible();
      await expect(page.getByRole('navigation',{name:'Main navigation'})).toBeHidden();
    }
  }
});


test('public header preserves dual logos, approved tools, shared content rail and guide/report journeys',async({page},info)=>{
 test.skip(info.project.name!=='desktop-1280','Desktop at 1600px');
 await page.setViewportSize({width:1600,height:900});
 await page.goto('/?action=landing');
 const header=page.locator('.public-home-header');
 const login=header.getByRole('link',{name:'Login',exact:true});
 await expect(login).toBeVisible();
 await expect(login).toHaveAttribute('href','?action=taxpayer_login');
 await expect(header.getByRole('navigation',{name:'Primary navigation'})).toHaveCount(0);
 const brand=header.getByRole('link',{name:'Sohojkor home',exact:true});
 await expect(brand.locator('.public-home-nbr-logo')).toBeVisible();
 await expect(brand.locator('.public-home-wordmark')).toBeVisible();
 const headerBox=await header.locator('.public-home-header__inner').boundingBox();
 const brandBox=await brand.boundingBox();
 const toolsBox=await header.locator('.public-home-header__tools').boundingBox();
 expect(headerBox&&brandBox&&toolsBox).toBeTruthy();
 expect(brandBox!.x).toBeGreaterThanOrEqual(headerBox!.x-1);
 expect(brandBox!.x+brandBox!.width).toBeLessThan(toolsBox!.x);
 expect(toolsBox!.x+toolsBox!.width).toBeLessThanOrEqual(headerBox!.x+headerBox!.width+1);
 await expect(page.locator('.citizen-public-hero__actions').getByRole('link',{name:'Login'})).toHaveCount(0);
 const bounds=await page.locator('.public-information-hub').boundingBox();
 expect(bounds).not.toBeNull();
 expect(bounds!.width).toBeGreaterThanOrEqual(1099);
 expect(bounds!.width).toBeLessThanOrEqual(1101);
 await brand.click();
 await page.getByTestId('home2-card-guide-action').click();
 await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
 await page.getByRole('link',{name:'Sohojkor home',exact:true}).click();
    await page.getByTestId('home2-root').getByRole('contentinfo').getByRole('button',{name:'Report',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Report a problem'})).toBeVisible();
});

test('public mobile menu opens guide and report in EN/BN without exposing private navigation',async({page},info)=>{
 test.skip(info.project.name!=='mobile-375','Mobile navigation at 375px');
 await page.goto('/?action=landing');
 await expect(page.locator('.public-home-header')).toBeHidden();
 await page.getByRole('button',{name:'Open menu'}).click();
 const sheet=page.getByRole('dialog',{name:'Services & menu'});
 await expect(sheet.getByRole('button',{name:'Login'})).toBeVisible();
 await sheet.getByRole('button',{name:'Help'}).click();
 await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
 await page.getByRole('button',{name:'Open menu'}).click();
 const next=page.getByRole('dialog',{name:'Services & menu'});
 await next.getByRole('button',{name:'বাংলা'}).click();
 const bnMenu=page.getByRole('dialog',{name:'সেবা ও মেনু'});
 await expect(bnMenu.getByRole('button',{name:'সহায়তা'})).toBeVisible();
 await bnMenu.getByRole('button',{name:'নিরাপত্তা অভিযোগ'}).click();
 await expect(page.getByRole('heading',{name:'সমস্যা জানান'})).toBeVisible();
});

test('taxpayer mobile header, persistent dock and two-tier full-width menu are accessible',async({page},info)=>{
 test.skip(info.project.name!=='mobile-375','One mobile workflow verifies requested navigation behavior');
 await page.setViewportSize({width:375,height:812});
 await page.goto('/?action=taxpayer_home');
 await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
 const header=page.locator('.citizen-header');
 await expect(header.getByRole('button',{name:'Open menu'})).toBeVisible();
 await expect(header.getByRole('button',{name:'Notifications'})).toBeVisible();
 const bounds=await page.evaluate(()=>{
   const bar=document.querySelector('.citizen-header')!.getBoundingClientRect();
   const menu=document.querySelector('.citizen-mobile-menu-trigger')!.getBoundingClientRect();
   const brand=document.querySelector('.citizen-brand')!.getBoundingClientRect();
   const notice=document.querySelector('.citizen-header__notification')!.getBoundingClientRect();
   return {menuX:menu.x,brandCenter:brand.x+brand.width/2,barCenter:bar.x+bar.width/2,noticeX:notice.x};
 });
 expect(bounds.menuX).toBeLessThan(bounds.brandCenter);
 expect(Math.abs(bounds.brandCenter-bounds.barCenter)).toBeLessThanOrEqual(3);
 expect(bounds.noticeX).toBeGreaterThan(bounds.brandCenter);
 await header.getByRole('button',{name:'Open menu'}).click();
 const dialog=page.getByRole('dialog',{name:'Services & menu'});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('navigation',{name:'Services navigation'})).toBeVisible();
 await expect(dialog.getByRole('region',{name:'Language and account'})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Exit workspace'})).toBeVisible();
 const edge=await dialog.boundingBox();
 expect(edge).not.toBeNull();
 expect(Math.abs(edge!.x)).toBeLessThanOrEqual(1);
 expect(Math.abs(edge!.width-375)).toBeLessThanOrEqual(2);
 await expect(dialog.getByText(/Demo scenario|Exit demonstration account|Account: user1/)).toHaveCount(0);
 await dialog.getByRole('button',{name:'বাংলা'}).click();
 await expect(page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('navigation',{name:'সেবার নেভিগেশন'})).toBeVisible();
 await page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('button',{name:'English'}).click();
 await dialog.getByRole('button',{name:'Close'}).click();
 await page.evaluate(()=>window.scrollTo(0,500));
 await expect(header).not.toHaveClass(/citizen-header--hidden/);
 await expect(header).not.toHaveAttribute('inert','');
 const bottomNav=page.locator('.citizen-bottom-nav');
 await expect(bottomNav).toBeVisible();
 for(const name of ['Overview','Activity','Tax Ledger'])await expect(bottomNav.getByRole('button',{name})).toBeVisible();
 await expect(page.locator('.citizen-corners')).toHaveCount(0);
 await expect(page.locator('.citizen-pay--expanded')).toBeVisible();
});

// Banner-dependent browser checks use explicitly published CMS rows;
// unavailable CMS must not revive unpublished bundled artwork.
test.beforeEach(async ({ page }) => { await mockPublishedBannerCms(page); });

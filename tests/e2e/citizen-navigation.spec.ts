import { mockPublishedBannerCms } from './mock-published-banners';
import { setWorkspaceLanguage } from './workspace-language';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('public hero opens payment while standalone receipt search stays accessible',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/?action=landing');
 await expect(page.locator('.home2-slider2__actions button')).toHaveCount(2);
 await expect(page.getByTestId('home2-other')).toHaveText(/^(?:Other Tax|অন্যান্য কর)$/);
 await expect(page.getByTestId('home2-reference')).toBeVisible();
 await expect(page.getByRole('dialog',{name:'Payment status & receipt'})).toHaveCount(0);
 await expect(page.getByTestId('slider2-artwork').first().locator('img')).toBeVisible();
 await expect(page.locator('.public-information-guide')).toHaveCount(0);
 await expect(page.locator('#public-how-it-works')).toBeHidden();
 await page.getByTestId('home2-pay').click();
 const payment=page.getByRole('dialog',{name:'Pay Tax'});
 await expect(payment.getByRole('button',{name:'Walk-in Payment'})).toBeVisible();
 await expect(payment.locator('[data-payer-relationship]')).toHaveCount(0);
 await payment.getByRole('button',{name:'Walk-in Payment'}).click();
 await expect(page).toHaveURL(/action=home-2/);
 await expect(payment.getByRole('progressbar',{name:'Payment progress'})).toHaveAttribute('aria-valuemax','3');
 await expect(payment.getByTestId('unified-tin-input')).toBeVisible();
});

test('guest cannot directly open taxpayer ledger or account activity', async ({page}) => {
  await page.goto('/?action=ledger');
  await expect(page.locator('#public-home-title')).toBeVisible();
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
 await expect(page.getByTestId('home2-root').getByRole('banner')).toBeVisible();
 await expect(page.getByTestId('home2-root').getByRole('button',{name:'Notifications'})).toHaveCount(0);
 await page.goto('/?action=user_guide');
 const publicHeader=page.getByTestId('unified-top-nav');
 await expect(publicHeader).toBeVisible();
 await expect(publicHeader.getByRole('button',{name:'Log in',exact:true})).toBeVisible();
 await expect(publicHeader.getByRole('button',{name:'Notifications'})).toHaveCount(0);
 const guestDock=page.getByTestId('public-unified-bottom-nav');
 await expect(guestDock).toBeVisible();
 await expect(guestDock.locator('button')).toHaveCount(4);
 await expect(guestDock.getByRole('button',{name:'Pay tax',exact:true})).toBeVisible();
 const guestColor=await publicHeader.evaluate(el=>getComputedStyle(el).backgroundColor);
 const guestLogoBackground=await publicHeader.getByTestId('home2-sohojkor-logo').evaluate(el=>getComputedStyle(el).backgroundColor);
 await page.goto('/?action=taxpayer_home');
 const enter=page.getByRole('button',{name:'Explore taxpayer workspace'});
 if(await enter.isVisible()) await enter.click();
 const taxpayerHeader=page.getByTestId('unified-top-nav');
 await expect(taxpayerHeader).toBeVisible();
 const taxpayerColor=await taxpayerHeader.evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(guestColor).toMatch(/^(?:rgb\(255,\s*255,\s*255\)|oklab\(0\.99999)/);
 expect(taxpayerColor).toMatch(/^(?:rgb\(255,\s*255,\s*255\)|oklab\(0\.99999)/);
 expect(guestLogoBackground).toBe('rgba(0, 0, 0, 0)');
 await expect(taxpayerHeader.getByRole('button',{name:'Notifications'})).toBeVisible();
 await expect(taxpayerHeader.getByRole('button',{name:'Profile',exact:true})).toHaveCount(0);
 const bottomNav=page.getByRole('navigation',{name:'Mobile primary navigation'});
 await expect(bottomNav).toBeVisible();
 await taxpayerHeader.locator('[data-mobile-dock-more="true"]').click();
 const accountMenu=page.getByRole('dialog',{name:'Services & menu'});
 await expect(accountMenu.getByRole('button',{name:'Overview',exact:true})).toBeVisible();
 const profile=accountMenu.getByRole('button',{name:'Profile',exact:true});
 await expect(profile).toBeVisible();
 const profileBounds=await profile.boundingBox();
 expect(profileBounds).not.toBeNull();
 expect(profileBounds!.width).toBeGreaterThanOrEqual(44);
 expect(profileBounds!.height).toBeGreaterThanOrEqual(44);
});

test('public mobile navigation keeps floating pill tabs and EN/BN without account-only items',async({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto('/?action=user_guide');
 const dock=page.getByTestId('public-unified-bottom-nav');
 await expect(dock).toBeVisible();
 await expect(dock.getByRole('button',{name:'Pay tax',exact:true})).toBeVisible();
 await expect(page.getByTestId('unified-top-nav').getByRole('button',{name:'Log in',exact:true})).toBeVisible();
 await expect(dock.getByRole('button',{name:'Beneficiaries'})).toHaveCount(0);
 await expect(page.getByRole('combobox',{name:'Demo role'})).toHaveCount(0);
 await setWorkspaceLanguage(page,'bn');
 await expect(dock.getByRole('button',{name:'কর পরিশোধ করুন',exact:true})).toBeVisible();
});

test('public information header and sections fit all requested widths',async({page},info)=>{
 test.skip(info.project.name!=='mobile-320','One runner covers the seven-width matrix');
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const width of [320,360,375,390,768,1024,1440]){
  await page.setViewportSize({width,height:812});
  await page.goto('/?action=landing');
  await expect(page.getByTestId('home2-root').getByRole('banner')).toBeVisible();
  await expect(page.getByTestId('home2-sohojkor-logo')).toBeVisible();
  await expect(page.locator('#public-home-title')).toBeVisible();
  await expect(page.locator('.home2-slider2__actions').getByRole('link',{name:'Log in'})).toHaveCount(0);
  const heroActions=page.locator('.home2-slider2__actions');
  const pay=await page.getByTestId('home2-pay').boundingBox();
  const travel=await page.getByTestId('home2-other').boundingBox();
  const search=page.getByTestId('home2-reference');
  const searchBox=await search.boundingBox();
  const heroBox=await page.getByTestId('home2-desktop-hero').boundingBox();
  expect(pay).not.toBeNull();
  expect(travel).not.toBeNull();
  expect(searchBox).not.toBeNull();
  expect(heroBox).not.toBeNull();
  expect(Math.abs(pay!.y-travel!.y),'both payment actions should share a row at '+width).toBeLessThan(2);
  if(width<960){
    expect(searchBox!.y,'receipt search must sit below the full banner at '+width).toBeGreaterThanOrEqual(heroBox!.y+heroBox!.height-2);
  }else{
    expect(searchBox!.x,'receipt search sits to the right of the banner at '+width).toBeGreaterThanOrEqual(heroBox!.x+heroBox!.width-2);
  }
  await expect(search).toBeVisible();
  const actionFit=await heroActions.evaluate(actions=>[...actions.querySelectorAll<HTMLButtonElement>('button')].every(button=>{
    const rect=button.getBoundingClientRect();
    const box=actions.getBoundingClientRect();
    return rect.left>=box.left-1 && rect.right<=box.right+1 && button.scrollWidth<=button.clientWidth+1;
  }));
  expect(actionFit,'both payment actions should fit their cells at '+width).toBe(true);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow,'horizontal overflow at '+width).toBeLessThanOrEqual(2);
  if(width<960){
    const nav=page.getByTestId('home2-root').getByRole('navigation',{name:'Mobile primary navigation'});
    await expect(nav).toBeVisible();
    await expect(nav.getByRole('button',{name:'Home',exact:true})).toHaveAttribute('aria-current','page');
    for(const label of ['Guide','Report','Pay tax'])await expect(nav.getByRole('button',{name:label,exact:true})).toBeVisible();
  }else{
    await expect(page.getByTestId('home2-card-guide-action')).toBeVisible();
  }
 }
});

test('payment flow suppresses global pay and preserves bilingual step guidance',async({page})=>{
  await page.goto('/?action=travel');
  await expect(page.locator('.citizen-pay')).toHaveCount(0);
  await expect(page.getByText('Payment steps', { exact: false })).toBeVisible();
  await setWorkspaceLanguage(page, 'bn');
  await expect(page.getByText('পেমেন্টের ধাপ', { exact: false })).toBeVisible();
});

test('citizen navigation has no automated serious accessibility violations',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile navigation audit evaluated in 320/375 variants');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?action=landing');
  const results=await new AxeBuilder({page}).include('[data-testid="home2-root"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  expect(results.violations).toEqual([]);
});


test('public guide remains reachable through the active desktop or mobile navigation',async({page})=>{
 await page.goto('/?action=landing');
 const guide=page.getByTestId('home2-root').getByTestId('home2-card-guide-action');
 await expect(guide).toBeVisible();
 await guide.click();
 await expect(page).toHaveURL(/action=user_guide/);
 await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
 await expect(page.locator('.citizen-public-hero__actions').getByRole('link',{name:'Log in'})).toHaveCount(0);
});

test('leaving an active payment through the logo confirms before discarding entered details', async ({page}) => {
  await page.goto('/?action=guest');
  await page.getByRole('radio', { name: 'My tax liability' }).check();
  await page.getByLabel('Taxpayer TIN').fill('123456789012');
  await page.getByRole('button', { name: 'Sohojkor home' }).click();
  const confirmExit = page.getByRole('dialog', { name: 'Leave this payment step?' });
  await expect(confirmExit).toBeVisible();
  await expect(confirmExit).toContainText('information entered so far will be lost');
  await confirmExit.getByRole('button', { name: 'Stay here' }).click();
  await expect(confirmExit).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Guest Income Tax Payment' })).toBeVisible();
  await expect(page.getByLabel('Taxpayer TIN')).toHaveValue('123456789012');

  await page.getByRole('button', { name: 'Sohojkor home' }).click();
  await page.getByRole('dialog', { name: 'Leave this payment step?' }).getByRole('button', { name: 'Leave payment' }).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
});


test('taxpayer persistent mobile navigation remains usable at audited phone, tablet, landscape and desktop widths', async ({page},info) => {
  test.skip(info.project.name!=='mobile-320','Single runner captures the full viewport matrix');
  for (const width of [320,360,375,390,430,600,768,900,1280]) {
    await page.setViewportSize({width,height:812});
    await page.goto('/?action=taxpayer_home');
    // Re-entering the same history entry can retain its visual sample role.
    // A new entry remains gated; both paths must reach the same dashboard.
    const enterSample = page.getByRole('button',{name:'Explore taxpayer workspace'});
    if (await enterSample.isVisible()) await enterSample.click();
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await page.screenshot({path:'test-results/screenshots/taxpayer-expanded-'+width+'.png',fullPage:false});
    const documentWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
    expect(documentWidth).toBeLessThanOrEqual(width+2);
    if(width<=900){
      const more=page.locator('[data-mobile-dock-more="true"]');
      await expect(more).toBeVisible();
      await more.click();
      const servicesMenu=page.locator('#citizen-menu-dialog');
      await expect(servicesMenu.getByRole('button',{name:'Travel tax',exact:true})).toBeVisible();
      const profile=servicesMenu.getByRole('button',{name:'Profile',exact:true});
      await expect(profile).toBeVisible();
      const profileBox=await profile.boundingBox();
      expect(profileBox).not.toBeNull();
      expect(profileBox!.width).toBeGreaterThanOrEqual(44);
      expect(profileBox!.height).toBeGreaterThanOrEqual(44);
      await servicesMenu.getByRole('button',{name:'Close'}).click();

      const headerMetrics=await page.evaluate(()=>{
        const header=document.querySelector<HTMLElement>('[data-testid="unified-top-nav"]');
        const brand=header?.querySelector<HTMLElement>('[data-testid="home2-header-brand"]');
        const notifications=header?.querySelector<HTMLElement>('[data-testid="unified-nav-notifications"]');
        const menu=header?.querySelector<HTMLElement>('[data-mobile-dock-more="true"]');
        if(!header||!brand||!notifications||!menu)return null;
        const hr=header.getBoundingClientRect();
        const br=brand.getBoundingClientRect();
        const nr=notifications.getBoundingClientRect();
        const mr=menu.getBoundingClientRect();
        const touchRects=[menu,notifications].map(b=>{
          const r=b.getBoundingClientRect();
          return {label:b.getAttribute('aria-label')||b.textContent?.trim()||'',w:r.width,h:r.height};
        });
        const dockItems=[...document.querySelectorAll<HTMLElement>('.citizen-bottom-nav__item')];
        const tabs=dockItems.filter(i=>i.classList.contains('taxpayer-mobile-dock__tab'));
        const dockIcons=tabs.map(i=>i.querySelector('svg')?.getBoundingClientRect().top??0);
        const payButton=dockItems.find(i=>i.classList.contains('taxpayer-mobile-dock__pay'));
        const payIcon=payButton?.querySelector('svg');
        const payRect=payButton?.getBoundingClientRect();
        const payIconRect=payIcon?.getBoundingClientRect();
        const centers=dockItems.map(i=>{const r=i.getBoundingClientRect();return r.top+r.height/2;});
        const payAligned=Boolean(payButton&&payRect&&payIconRect&&(getComputedStyle(payButton).flexDirection==='column'
          ? Math.abs(payIconRect.top-dockIcons[0])<=2
          : Math.abs(payIconRect.top+payIconRect.height/2-(payRect.top+payRect.height/2))<=2));
        const dockClipped=dockItems.some(i=>{
          const s=i.querySelector('span');
          return s ? s.scrollWidth>s.clientWidth+1 : false;
        });
        const dockHeights=dockItems.map(i=>{const r=i.getBoundingClientRect();return {w:r.width,h:r.height};});
        return {
          noOverlap:hr.left-1<=mr.left && mr.right<=br.left+1 && br.right<=nr.left+1 && nr.right<=hr.right+1,
          touchRects,
          dockIconSpread:dockIcons.length===3?Math.max(...dockIcons)-Math.min(...dockIcons):Infinity,
          dockCenterSpread:centers.length===4?Math.max(...centers)-Math.min(...centers):Infinity,
          payAligned,
          dockClipped,
          dockHeights,
        };
      });
      expect(headerMetrics).not.toBeNull();
      expect(headerMetrics!.noOverlap,'No overlap between brand and utilities at '+width).toBe(true);
      for(const t of headerMetrics!.touchRects){
        expect(t.w,'Control width >=44 at '+width+': '+t.label).toBeGreaterThanOrEqual(44);
        expect(t.h,'Control height >=44 at '+width+': '+t.label).toBeGreaterThanOrEqual(44);
      }
      expect(headerMetrics!.dockIconSpread,'Navigation tab icons align on one horizontal row at '+width).toBeLessThanOrEqual(2);
      expect(headerMetrics!.dockCenterSpread,'All four dock hit targets share a centerline at '+width).toBeLessThanOrEqual(2);
      expect(headerMetrics!.payAligned,'Pay icon follows the approved row/column layout at '+width).toBe(true);
      expect(headerMetrics!.dockClipped,'Bottom dock labels must wrap without horizontal clipping at '+width).toBe(false);
      for(const d of headerMetrics!.dockHeights){
        expect(d.w).toBeGreaterThanOrEqual(44);
        expect(d.h).toBeGreaterThanOrEqual(44);
      }
    }else if(width>=1440){
      await expect(page.getByRole('button',{name:'Pay Tax menu'})).toBeVisible();
    }
    if(width<=900) {
      const header=page.locator('.citizen-header');
      const bottomNav=page.locator('.citizen-bottom-nav');
      await expect(bottomNav).toBeVisible();
      for(const name of ['Home','Beneficiaries','Activity']) await expect(bottomNav.getByRole('button',{name,exact:true})).toBeVisible();
      await expect(bottomNav.getByRole('button',{name:'Pay — select payment type'})).toHaveText('Pay tax');
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.evaluate(()=>{
        const spacer=document.createElement('div');
        spacer.style.height='1000px';spacer.setAttribute('aria-hidden','true');
        document.querySelector('main#main-content')!.append(spacer);
        window.scrollTo(0,450);
      });
      await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(145);
      const compact=page.getByTestId('mobile-compact-nav');
      await expect(compact).toBeVisible();
      await expect(header).toHaveAttribute('inert','');
      await expect(header).toBeHidden();
      await expect(bottomNav).toHaveCount(0);
      for(const name of ['Open menu','Notifications','Home','Pay — select payment type']){
        const control=compact.getByRole('button',{name,exact:true});
        await expect(control).toBeVisible();
        const box=await control.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({path:'test-results/screenshots/taxpayer-compact-'+width+'.png',fullPage:false});
      await compact.getByRole('button',{name:'Home',exact:true}).click();
      await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(64);
      await expect(header).toBeVisible();
      await expect(header).not.toHaveAttribute('inert','');
      await expect(bottomNav).toBeVisible();
      await expect(compact).toHaveCount(0);
    } else if (width >= 1440) {
      await expect(page.getByRole('complementary',{name:'Taxpayer desktop navigation'})).toBeVisible();
      await expect(page.getByRole('navigation',{name:'Main navigation'})).toBeHidden();
    }
  }
  // Short landscape <=450px height check: dock & header stay non-overlapping with >=44px targets
  await page.setViewportSize({width:812,height:420});
  await page.goto('/?action=taxpayer_home');
  const enterSample=page.getByRole('button',{name:'Explore taxpayer workspace'});
  if(await enterSample.isVisible()) await enterSample.click();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  const landscape=await page.evaluate(()=>{
    const dockItems=[...document.querySelectorAll<HTMLElement>('.citizen-bottom-nav__item')];
    return {
      overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      minHeight:dockItems.length?Math.min(...dockItems.map(i=>i.getBoundingClientRect().height)):0,
    };
  });
  expect(landscape.overflow).toBeLessThanOrEqual(2);
  expect(landscape.minHeight).toBeGreaterThanOrEqual(44);
});


test('public header keeps unified layout within the approved width and routes to User Guide',async({page},info)=>{
 test.skip(info.project.name!=='desktop-1280','Desktop at 1600px');
 await page.setViewportSize({width:1600,height:900});
 await page.goto('/?action=landing');
 const home2Header=page.getByTestId('home2-root').getByRole('banner');
 await expect(home2Header.getByRole('button',{name:'Log in'})).toBeVisible();
 await page.getByTestId('home2-card-guide-action').click();
 await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
 const topNav=page.getByTestId('unified-top-nav');
 const home=topNav.getByTestId('home2-header-brand');
 const login=topNav.getByRole('button',{name:'Log in'});
 await expect(home).toHaveAttribute('href',/\?action=home-2/);
 await expect(login).toBeVisible();
 const bounds=await page.locator('[data-public-page-shell="true"]').boundingBox();
 expect(bounds).not.toBeNull();
 expect(bounds!.width).toBeGreaterThanOrEqual(1100);
 expect(bounds!.width).toBeLessThanOrEqual(1242);
 await home.click();
 await page.getByTestId('home2-root').getByRole('contentinfo').getByRole('button',{name:'Report',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Report a problem'})).toBeVisible();
});

test('public mobile navigation opens guide and report in EN/BN without exposing private navigation',async({page},info)=>{
 test.skip(info.project.name!=='mobile-375','Mobile navigation at 375px');
 await page.goto('/?action=landing');
 await page.getByTestId('home2-root').getByTestId('public-unified-bottom-nav').getByRole('button',{name:'Guide'}).click();
 await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
 const dock=page.getByTestId('public-unified-bottom-nav');
 await expect(dock).toBeVisible();
 await expect(page.getByTestId('unified-top-nav').getByRole('button',{name:'Log in'})).toBeVisible();
 await expect(dock.getByRole('button',{name:'Beneficiaries'})).toHaveCount(0);
 await setWorkspaceLanguage(page,'bn');
 await expect(page.getByRole('heading',{name:'সহজকর ব্যবহার নির্দেশিকা'})).toBeVisible();
 await dock.getByRole('button',{name:'রিপোর্ট',exact:true}).click();
 await expect(page.getByRole('heading',{name:'সমস্যা জানান'})).toBeVisible();
});

test('taxpayer mobile header, persistent dock and two-tier full-width menu are accessible',async({page},info)=>{
 test.skip(info.project.name!=='mobile-375','One mobile workflow verifies requested navigation behavior');
 await page.setViewportSize({width:375,height:812});
 await page.goto('/?action=taxpayer_home');
 await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
 const header=page.getByTestId('unified-top-nav');
 await expect(header.getByRole('button',{name:'Notifications'})).toBeVisible();
 await expect(header.getByRole('button',{name:'Profile',exact:true})).toHaveCount(0);
 const bounds=await page.evaluate(()=>{
   const bar=document.querySelector('[data-testid="unified-top-nav"]')!.getBoundingClientRect();
   const brand=document.querySelector('[data-testid="unified-top-nav"] [data-testid="home2-header-brand"]')!.getBoundingClientRect();
   const notice=document.querySelector('[data-testid="unified-nav-notifications"]')!.getBoundingClientRect();
   const menu=document.querySelector('[data-testid="unified-top-nav"] [data-mobile-dock-more="true"]')!.getBoundingClientRect();
   return {barHeight:bar.height,barLeft:bar.left,barRight:bar.right,brand,notice,menu};
 });
 expect(bounds.barHeight).toBeGreaterThanOrEqual(60);
 expect(bounds.menu.left).toBeGreaterThanOrEqual(bounds.barLeft-1);
 expect(bounds.menu.right).toBeLessThanOrEqual(bounds.brand.left+1);
 expect(bounds.brand.right).toBeLessThanOrEqual(bounds.notice.left+1);
 expect(bounds.notice.right).toBeLessThanOrEqual(bounds.barRight+1);
 for (const rect of [bounds.notice, bounds.menu]) {
   expect(rect.width).toBeGreaterThanOrEqual(44);
   expect(rect.height).toBeGreaterThanOrEqual(44);
 }
 await page.locator('[data-mobile-dock-more="true"]').click();
 const dialog=page.getByRole('dialog',{name:'Services & menu'});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('navigation',{name:'Services navigation'})).toBeVisible();
 await expect(dialog.getByRole('region',{name:'Language and account'})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Exit workspace'})).toBeVisible();
 const profile=dialog.getByRole('button',{name:'Profile',exact:true});
 await expect(profile).toBeVisible();
 const profileBounds=await profile.boundingBox();
 expect(profileBounds).not.toBeNull();
 expect(profileBounds!.height).toBeGreaterThanOrEqual(44);
 expect(profileBounds!.width).toBeGreaterThanOrEqual(44);
 const edge=await dialog.boundingBox();
 expect(edge).not.toBeNull();
 expect(Math.abs(edge!.x)).toBeLessThanOrEqual(1);
 expect(Math.abs(edge!.width-375)).toBeLessThanOrEqual(2);
 await expect(dialog.getByText(/Demo scenario|Exit demonstration account|Account: user1/)).toHaveCount(0);
 await dialog.getByRole('button',{name:'বাংলা'}).click();
 await expect(page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('navigation',{name:'সেবার নেভিগেশন'})).toBeVisible();
 await page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('button',{name:'English'}).click();
 await dialog.getByRole('button',{name:'Close'}).click();
 const bottomNav=page.locator('.citizen-bottom-nav');
 await expect(bottomNav).toBeVisible();
 for(const name of ['Home','Beneficiaries','Activity'])await expect(bottomNav.getByRole('button',{name,exact:true})).toBeVisible();
 await expect(bottomNav.getByRole('button',{name:'Pay — select payment type'})).toHaveText('Pay tax');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>{
   const spacer=document.createElement('div');spacer.style.height='1000px';spacer.setAttribute('aria-hidden','true');
   document.querySelector('main#main-content')!.append(spacer);window.scrollTo(0,500);
 });
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(145);
 const compact=page.getByTestId('mobile-compact-nav');
 await expect(compact).toBeVisible();
 await expect(header).toHaveAttribute('inert','');
 await expect(header).toBeHidden();
 await expect(bottomNav).toHaveCount(0);
 for(const name of ['Open menu','Notifications','Home','Pay — select payment type'])await expect(compact.getByRole('button',{name,exact:true})).toBeVisible();
 await compact.getByRole('button',{name:'Home',exact:true}).click();
 await expect(header).toBeVisible();
 await expect(bottomNav).toBeVisible();
 await expect(compact).toHaveCount(0);
 await expect(bottomNav.locator('.citizen-bottom-nav__item--pay')).toBeVisible();
});

// Banner-dependent browser checks use explicitly published CMS rows;
// unavailable CMS must not revive unpublished bundled artwork.
test.beforeEach(async ({ page }) => { await mockPublishedBannerCms(page); });

import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import {mockActivitySql} from './mock-activity-sql';
import { fillTravelDetails } from './travel-tax-test-helper';
import { openTravelTaxFromBanner } from './public-travel-tax-entry';
import {expect,test,type Page} from '@playwright/test';
import {openTaxpayerTravelTax} from './taxpayer-travel-menu-helper';
import {blockDisconnectedFunctions,seedDisconnectedAuthorizations} from './disconnected-demo-fixtures';
import type {DemoAuthorization} from '../../src/services/demoAuthorizations';

async function enterUser1(page:Page,disconnected=false){
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/authorizations?actor=*',route=>route.fulfill({
    status:200,contentType:'application/json',body:'{"success":true,"data":[]}'
  }));
  await page.goto('/?action=taxpayer_login');
  await page.getByLabel('TIN',{exact:true}).fill(testLoginTin('user1'));
  await page.getByLabel('Password',{exact:true}).fill('user1');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
}

test('mobile transaction details use a contained sheet with a visible close control',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile detail reflow');
  await mockActivitySql(page);
  await enterUser1(page);
  await page.goto('/?action=history&qaScenario=1&scenarioYear=2025-2026');
  await page.getByTestId('user1-synthetic-workspace').locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').first().click();
  const dialog=page.locator('.taxpayer-transaction-detail');
  await expect(dialog).toHaveClass(/taxpay-modal/);
  await expect(dialog.getByRole('button',{name:'Close transaction details'})).toBeVisible();
  // The modal enters with motion; visibility alone can precede the last
  // fractional transform frame. Wait for stable in-viewport geometry without
  // relaxing the original strict boundary expectation.
  await expect.poll(async()=>{
    const bounds=await dialog.boundingBox();
    return bounds?bounds.y+bounds.height:Number.POSITIVE_INFINITY;
  },{timeout:5000}).toBeLessThanOrEqual(page.viewportSize()!.height+1);
  const geometry=await dialog.evaluate(element=>{
    const rect=element.getBoundingClientRect();
    const body=element.querySelector('.taxpay-modal__body')!;
    return {left:rect.left,right:rect.right,bottom:rect.bottom,viewportWidth:innerWidth,viewportHeight:innerHeight,
      scrolls:getComputedStyle(body).overflowY,headerWidth:element.querySelector('.taxpay-modal__header')!.getBoundingClientRect().width};
  });
  expect(geometry.left).toBeGreaterThanOrEqual(-1);
  expect(geometry.right).toBeLessThanOrEqual(geometry.viewportWidth+1);
  expect(geometry.bottom).toBeLessThanOrEqual(geometry.viewportHeight+1);
  expect(geometry.scrolls).toBe('auto');
  const renderedHeight=await dialog.evaluate(element=>element.getBoundingClientRect().height);
  // The sheet grows with real content, and must stay below the former 88dvh
  // minimum even at the smallest supported viewport.
  expect(renderedHeight).toBeLessThan(page.viewportSize()!.height*.87);
  await dialog.getByRole('button',{name:'Close transaction details'}).click();
  await expect(dialog).toHaveCount(0);
});

test('mobile account-only overview remains contained without fictional source controls',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile chart geometry');
  await enterUser1(page);
  const chart=page.getByTestId('dashboard-payment-analytics');
  await expect(page.locator('.taxpay-bento-position')).toHaveCount(0);
  await expect(chart).toBeVisible();
  await expect(chart).toHaveAttribute('data-chart-source','recorded');
  await expect(chart.getByTestId('dashboard-chart-source')).toHaveCount(0);
  await expect(chart).not.toContainText('113,500');
  const bounds=await chart.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width+1);
});

test('mobile SQL event ledger preserves readable entries without inventing balances',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile ledger reflow');
  await mockActivitySql(page);
  await enterUser1(page);
  await page.goto('/?action=ledger&qaScenario=1&scenarioYear=2025-2026');
  const ledger=page.getByTestId('event-tax-ledger');
  await expect(ledger).toBeVisible();
  await expect(page.getByText('No ledger records are available for this account yet.')).toHaveCount(0);
  await expect(ledger.getByTestId('event-ledger-table')).toBeHidden();
  const entry=ledger.locator('li.taxpay-mobile-table-card[role="button"]').first();
  await expect(entry).toBeVisible();
  await expect(entry).toHaveAttribute('role','button');
  await expect(entry.locator('button')).toHaveCount(0);
  await expect(ledger.getByText('Calculated balance for selected year')).toBeVisible();
  await entry.click();
  const detail=page.getByTestId('tax-event-details');
  await expect(detail).toContainText('Ledger entry ID');
  await expect(detail.getByText('Running balance (৳)',{exact:true}).locator('..').locator('dd')).toHaveText('৳ 25,000');
  await expect(detail.getByText('Effect on balance',{exact:true}).locator('..').locator('dd')).toHaveText('None confirmed');
  await expect(detail).toContainText('Simulation only — no official financial effect.');
  await expect(detail).toContainText('Source system');
  await expect(detail).toContainText('Effect on balance');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
});

test('authorization input and compact delete confirmation remain within mobile viewport',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile authorization reflow');
  const disconnected=process.env.VITE_SUPABASE_DISABLED==='true';
  const noRemote=disconnected?await blockDisconnectedFunctions(page):()=>0;
  const row:DemoAuthorization={id:'9e13df95-85ec-4548-8363-467a6d6e95f0',payerId:'user1',taxpayerId:'user3',
    status:'REVOKED',requestedAt:Date.now()-300000,codeExpiresAt:Date.now()+300000,consentCode:'0000',
    confirmedAt:null,activeUntil:null,attempts:0,revokedAt:Date.now()-100000,codeResends:0,codeSentAt:null};
  await enterUser1(page,disconnected);
  // This geometry test stubs the authorization endpoint. Supply its matching
  // fictional session token locally; the separate real-Edge SQL test proves
  // fabricated capabilities cannot authorize a hosted account.
  await page.evaluate(() => {
    sessionStorage.setItem('taxpay-taxpayer-preview-user','user1');
    sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify({
      profileId:'user1',capability:'A'.repeat(43),
      paymentSessionId:'00000000-0000-4000-8000-000000000001',
      language:'en',selectedListId:null
    }));
  });
  if(disconnected)await seedDisconnectedAuthorizations(page,[row]);
  else{
    await page.unroute('**/functions/v1/demo-story1-taxpay/authorizations?actor=*');
    await page.route('**/functions/v1/demo-story1-taxpay/authorizations?actor=*',route=>route.fulfill({
      status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[row]})
    }));
  }
  await page.goto('/?action=manage_authorization');
  const auth=page.getByTestId('manage-authorization');
  await auth.getByRole('button',{name:'Add'}).click();
  const form=auth.locator('.taxpay-auth-add');
  await expect(form.getByLabel('Taxpayer account reference')).toBeVisible();
  await expect(form.getByRole('button',{name:'Request authorization'})).toBeVisible();
  await auth.getByRole('button',{name:'Delete',exact:true}).click();
  const confirm=auth.getByRole('button',{name:'Confirm delete'});
  await expect(confirm).toBeVisible();
  await expect(confirm).toHaveCSS('background-color','rgb(255, 255, 255)');
  // Preserve the current scoped authorization danger palette and outlined action.
  await expect(confirm).toHaveCSS('color','rgb(185, 28, 28)');
  await expect(confirm).toHaveCSS('border-top-color','rgb(185, 28, 28)');
  const cancel=auth.getByRole('button',{name:'Cancel'});
  await expect(cancel).toHaveCSS('background-color','rgb(255, 255, 255)');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  await cancel.click();
  await expect(confirm).toHaveCount(0);
  expect(noRemote()).toBe(0);
});

test('mobile Travel Tax keeps the total and Continue in separate contained regions',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile payment journey geometry');
  await page.goto('/?action=landing');
  // Use the existing tested public Travel Tax entry without the removed subtype picker.
  await openTravelTaxFromBanner(page);
  const dialog=page.getByRole('dialog',{name:'Travel tax'});
  const footer=dialog.locator('.travel-flow__footer-actions');
  // The approved mobile journey places a collapsible calculation in its fixed footer,
  // not the old desktop rail. Keep the total above the primary action without overflow.
  const summary=dialog.getByTestId('mobile-payment-calculation');
  const next=footer.getByRole('button',{name:'Continue to travel details'});
  await expect(summary).toHaveCount(0);
  await expect(next).toBeVisible();
  await fillTravelDetails(dialog, { mode: 'WATER' });
  const [nextBox,summaryBox,footerBox]=await Promise.all([footer.getByRole('button',{name:'Continue to review'}).boundingBox(),summary.boundingBox(),footer.boundingBox()]);
  expect(nextBox).not.toBeNull();expect(summaryBox).not.toBeNull();expect(footerBox).not.toBeNull();
  const width=page.viewportSize()!.width;
  expect(nextBox!.x).toBeGreaterThanOrEqual(0);
  expect(nextBox!.x+nextBox!.width).toBeLessThanOrEqual(width+1);
  expect(nextBox!.width).toBeGreaterThan(80);
  expect(summaryBox!.x).toBeGreaterThanOrEqual(0);
  expect(summaryBox!.x+summaryBox!.width).toBeLessThanOrEqual(width+1);
  expect(footerBox!.y).toBeGreaterThanOrEqual(summaryBox!.y);
  await expect(summary.locator('summary')).toContainText('1,000');
  await summary.locator('summary').click();
  await expect(summary.locator('dl')).toBeVisible();
  await footer.getByRole('button', { name: 'Continue to review' }).click();
  await expect(dialog.locator('.travel-flow__passenger-table tbody tr')).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
});

test('desktop Travel Tax keeps long journey descriptions readable in the calculation panel',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Desktop long-label layout');
  await page.goto('/?action=landing');
  // Use the existing tested public Travel Tax entry without the removed subtype picker.
  await openTravelTaxFromBanner(page);
  const dialog=page.getByRole('dialog',{name:'Travel tax'});
  await fillTravelDetails(dialog);
  const age=dialog.locator('.travel-flow__age-breakdown');
  await expect(age).toContainText('Age 34 on travel date');
  const box=await age.boundingBox();
  const side=await dialog.locator('.travel-flow__summary').boundingBox();
  expect(box).not.toBeNull();
  expect(side).not.toBeNull();
  expect(box!.x + box!.width).toBeLessThanOrEqual(side!.x + side!.width + 1);
  await dialog.getByRole('button',{name:'Continue to review'}).click();
  await expect(dialog.getByTestId('travel-unified-final-preview')).toBeVisible();
  await expect(dialog.locator('.travel-flow__summary')).toBeHidden();
});

test('mobile bento retains separate travel tax and opens its approved payment modal',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile travel-tax shortcut');
  await enterUser1(page);
  await expect(page.locator('.taxpay-bento-position')).toHaveCount(0);
  // The account-only overview uses a compact state without inventing a chart.
  await expect(page.getByTestId('dashboard-payment-analytics')).toBeVisible();
  await expect(page.getByTestId('dashboard-chart-source')).toHaveCount(0);
  await openTaxpayerTravelTax(page);
  const dialog=page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const bounds=await dialog.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(-1);
  expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width+1);
});

test('mobile public Help entry clears the footer identity area',async({page},info)=>{
  test.skip(info.project.name==='desktop-1280','Mobile footer geometry');
  await page.goto('/?action=landing');
  const home2=page.getByTestId('home2-root');
  await expect(home2).toBeVisible();
  await expect(home2.getByTestId('home2-help-trigger')).toBeVisible();
  await home2.getByTestId('home2-card-guide-action').click();
  await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    window.scrollTo(0,document.documentElement.scrollHeight);
  });
  const footerBrand=page.getByTestId('public-footer-brand-box');
  await expect(footerBrand).toBeVisible();
  const help=await page.getByTestId('home2-help-trigger').boundingBox();
  const identity=await footerBrand.boundingBox();
  expect(help).not.toBeNull();expect(identity).not.toBeNull();
  const overlap=help!.x < identity!.x+identity!.width && help!.x+help!.width > identity!.x &&
    help!.y < identity!.y+identity!.height && help!.y+help!.height > identity!.y;
  expect(overlap).toBe(false);
});

test('signed-in Transactions provides payment reference search without a separate Track payment tab',async({page})=>{
  const reference='DEMO-PAY-23-01';
  await enterUser1(page);
  await page.goto('/?action=history&qaScenario=1&scenarioYear=2025-2026');
  const tabs=page.getByRole('navigation',{name:'Activity sections'});
  await expect(tabs.getByRole('button',{name:'Track payment'})).toHaveCount(0);
  await expect(tabs.getByRole('button',{name:'Transactions'})).toHaveAttribute('aria-current','page');
  await expect(page.locator('.taxpayer-transaction-panel')).toBeVisible();
  await page.getByRole('combobox',{name:'Assessment year'}).selectOption('2023-2024');
  await page.getByRole('searchbox',{name:'Search transaction reference'}).fill(reference);
  await expect(page.locator('[data-testid="taxpayer-transaction-table"] tbody tr')).toHaveCount(1);
  await page.getByTestId('user1-synthetic-workspace').locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').first().click();
  await expect(page.locator('.taxpayer-transaction-detail')).toBeVisible();
  await page.getByRole('button',{name:'Close transaction details'}).click();
  await page.reload();
  await expect(tabs.getByRole('button',{name:'Transactions'})).toHaveAttribute('aria-current','page');
  await expect(page.getByRole('heading',{name:'Payments & activity'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Track payment'})).toHaveCount(0);
});

test('guest Track payment still uses the established public lookup modal',async({page})=>{
  await page.goto('/?action=verify');
  await expect(page.locator('#public-home-title')).toBeVisible();
  await expect(page.getByRole('dialog',{name:'Payment status & receipt'})).toBeVisible();
});

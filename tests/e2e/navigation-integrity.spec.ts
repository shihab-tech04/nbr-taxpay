import { setWorkspaceLanguage } from './workspace-language';
import {expect, test} from '@playwright/test';
import { enterTaxPayService, openLegacyTaxServiceChoice } from './pay-tax-entry-helper';
import { openTravelTaxFromBanner } from './public-travel-tax-entry';
import {openPublicInformationFromDefaultHome} from './public-default-shell';

test('public header, user-guide topics, footer links, language and browser history reach their intended destinations', async ({page}) => {
  await openPublicInformationFromDefaultHome(page);
  if(page.viewportSize()!.width<=900){
    await page.getByRole('button',{name:'Open menu'}).click();
    await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'Help'}).click();
  } else {
    await page.getByRole('navigation',{name:'Primary navigation'}).getByRole('link',{name:'User guide'}).click();
  }
  await expect(page).toHaveURL(/action=user_guide/);
  await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
  // Mobile Help targets Security & support; desktop User guide opens Payment basics.
  if (page.viewportSize()!.width <= 900) {
    await expect(page.getByRole('heading', { name: 'Security & support' })).toBeVisible();
  } else {
    await expect(page.getByRole('heading', { name: 'Payment basics' })).toBeVisible();
  }
  await page.getByRole('button',{name:'Travel tax',exact:true}).click();
  await expect(page).toHaveURL(/action=user_guide&category=travel/);
  await expect(page.getByRole('heading',{name:'Travel tax',exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Travel tax',exact:true})).toBeVisible();
  // This destination is the same route with a different tab; it must select the target tab.
  const footer = page.getByRole('contentinfo',{name:'Sohojkor footer'});
  if(page.viewportSize()!.width<=900) {
    await page.evaluate(() => window.scrollTo(0,document.documentElement.scrollHeight));
    await footer.locator('.public-footer__mobile-more > summary').click();
  }
  await footer.getByRole('button',{name:'Security & support'}).click();
  await expect(page).toHaveURL(/action=user_guide&category=security/);
  await expect(page.getByRole('heading',{name:'Security & support'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Security & support'})).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/action=user_guide&category=travel/);
  await expect(page.getByRole('heading',{name:'Travel tax',exact:true})).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('heading',{name:'Security & support'})).toBeVisible();
  await setWorkspaceLanguage(page,'bn');
  await expect(page).toHaveURL(/lang=bn/);
  await page.reload();
  await expect(page.getByRole('heading',{name:'সহজকর ব্যবহার নির্দেশিকা'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'নিরাপত্তা ও সহায়তা'})).toBeVisible();
});

test('public footer utility links open their actual destinations without copying the top navigation', async ({page}) => {
  await openPublicInformationFromDefaultHome(page);
  const footer = page.getByRole('contentinfo',{name:'Sohojkor footer'});
  const revealMobileFooterLinks = async () => {
    if(page.viewportSize()!.width<=900){
      await page.evaluate(() => window.scrollTo(0,document.documentElement.scrollHeight));
      const details=footer.locator('.public-footer__mobile-more');
      if(!(await details.evaluate(element => (element as HTMLDetailsElement).open)))
        await details.locator('summary').click();
    }
  };
  await revealMobileFooterLinks();
  await footer.getByRole('button',{name:'Receipts & corrections'}).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('action')).toBe('user_guide');
  await expect.poll(() => new URL(page.url()).searchParams.get('category')).toBe('records');
  await expect(page.getByRole('heading',{name:'Receipts & corrections'})).toBeVisible();
  await revealMobileFooterLinks();
  await footer.getByRole('button',{name:'Payment status & receipt'}).click();
  await expect(page).toHaveURL(/action=verify/);
  await expect(page.getByRole('dialog',{name:'Payment status & receipt'})).toBeVisible();
});

test('public payment and receipt actions reach their dedicated flows', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?action=landing');
  await expect(page.getByTestId('home2-root')).toBeVisible();
  const search=page.getByTestId('home2-root').getByRole('searchbox',{name:'Find a payment record'});
  await expect(search).toBeVisible();
  await search.fill('NO-SUCH-REFERENCE-98765');
  await search.press('Enter');
  await expect(page).toHaveURL(/action=verify/);
  await expect(page.getByRole('dialog',{name:/Payment status & receipt/}).getByLabel('Challan, token or transaction reference')).toHaveValue('NO-SUCH-REFERENCE-98765');
  await expect(page.getByRole('dialog',{name:'Payment status & receipt'})).toBeVisible();
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const services=page.getByRole('dialog',{name:'Pay Tax'});
  await expect(services).toBeVisible();
  await enterTaxPayService(services, 'TAX_WITH_RETURN');
  await expect(page).toHaveURL(/action=user_guide/);
  await expect(services.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  await expect(services.locator('.payment-form-section')).toHaveCount(1);
  await page.goto('/?action=landing');
  await openTravelTaxFromBanner(page);
  await expect(page.getByRole('dialog',{name:/Travel tax/})).toBeVisible();
  await page.getByRole('dialog').getByRole('button',{name:'Close modal'}).click();

  await page.goto('/?action=verify');
  const receiptDialog = page.getByRole('dialog',{name:'Payment status & receipt'});
  await expect(receiptDialog).toBeVisible();
  await receiptDialog.getByRole('button',{name:/Use reference:/}).first().click();
  await expect(receiptDialog.locator('.receipt-view--embedded')).toBeVisible();
  await expect(receiptDialog.getByRole('button',{name:'Back to search'})).toHaveCount(0);
  await expect(page).toHaveURL(/action=verify/);
  await expect(page.getByRole('heading',{name:'Private taxpayer workspace'})).toHaveCount(0);
  await receiptDialog.getByRole('button',{name:'Close modal'}).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
});

test('legacy tracking links retain the sample Transactions workspace without separate lookup', async ({page}) => {
  await page.goto('/?action=history&demoUser=user1&trackPayment=1');
  await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible();
  const tabs=page.getByRole('navigation',{name:'Activity sections'});
  await expect(tabs.getByRole('button',{name:'Track payment'})).toHaveCount(0);
  await expect(tabs.getByRole('button',{name:'Transactions'})).toHaveAttribute('aria-current','page');
  await expect(page.locator('.taxpayer-transaction-panel')).toBeVisible();
  await expect(page.locator('.receipt-lookup')).toHaveCount(0);
  await tabs.getByRole('button',{name:'Issues & corrections'}).click();
  await expect(page).toHaveURL(/action=corrections/);
  await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible();
});

test('Bengali sample Transactions remains searchable without tracking tab', async ({page}) => {
  await page.goto('/?action=history&demoUser=user1&lang=bn');
  await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible();
  const tabs=page.getByRole('navigation',{name:'লেনদেনের বিভাগ'});
  await expect(tabs.getByRole('button',{name:'পেমেন্ট অনুসন্ধান'})).toHaveCount(0);
  await expect(tabs.getByRole('button',{name:'লেনদেনসমূহ'})).toHaveAttribute('aria-current','page');
  await expect(page.getByRole('heading',{name:'পেমেন্ট ও লেনদেন'})).toBeVisible();
  await expect(page.locator('.taxpayer-transaction-panel')).toBeVisible();
  await expect(page.getByRole('searchbox',{name:'লেনদেন রেফারেন্স খুঁজুন'})).toBeVisible();
});

test('missing transaction searches do not launch private or public lookup', async ({page}) => {
  await page.goto('/?action=history&demoUser=user1');
  const search=page.getByRole('searchbox',{name:'Search transaction reference'});
  await search.fill('NO-SUCH-ACCOUNT-REFERENCE');
  await expect(page.locator('[data-testid="taxpayer-transaction-table"] tbody tr')).toHaveCount(0);
  await expect(page.locator('.receipt-lookup')).toHaveCount(0);
  const tabs=page.getByRole('navigation',{name:'Activity sections'});
  await tabs.getByRole('button',{name:'Issues & corrections'}).click();
  await expect(page).toHaveURL(/action=corrections/);
  await expect(page.getByRole('heading',{name:'Public Report'})).toHaveCount(0);
});

test('public missing-record reports keep their existing incident destination', async ({page}) => {
  // Deterministic, empty browser-session readback: this exercises the genuine
  // no-match response without claiming an invented/official public SQL record.
  await page.route(/\/demo-story1-taxpay\/payments\?sessionId=/, async route => {
    await route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({success:true,simulationOnly:true,data:{items:[],total:0}}),
    });
  });
  for (const language of ['en','bn'] as const) {
    await page.goto('/?action=verify&lang='+language);
    await expect(page).toHaveURL(/action=verify(?:&|$)/);
    const bn=language==='bn';
    const modal=page.getByRole('dialog',{name:bn?'পেমেন্টের অবস্থা ও রসিদ':'Payment status & receipt'});
    const lookup=modal.locator('.receipt-lookup');
    await expect(lookup).toBeVisible();
    await lookup.getByRole('textbox',{name:bn?'চালান, টোকেন বা লেনদেনের রেফারেন্স':'Challan, token or transaction reference'})
      .fill('NO-SUCH-PUBLIC-REFERENCE');
    await lookup.getByRole('button',{name:bn?'রেকর্ড খুঁজুন':'Search records'}).click();
    await expect(lookup.getByTestId('receipt-mobile-required')).toBeVisible();
    await expect(lookup.getByRole('heading',{name:bn?'কোনো মিল পাওয়া যায়নি':'No matching record'})).toHaveCount(0);
    await expect(lookup.locator('.receipt-view')).toHaveCount(0);

    await lookup.getByRole('textbox',{name:bn?'রসিদের মোবাইল নম্বর':'Receipt mobile number'})
      .fill('01712345678');
    await lookup.getByRole('button',{name:bn?'রেকর্ড খুঁজুন':'Search records'}).click();
    await expect(lookup.getByRole('heading',{name:bn?'কোনো মিল পাওয়া যায়নি':'No matching record'})).toBeVisible();
    await expect(lookup.getByTestId('receipt-mobile-required')).toHaveCount(0);
    await expect(lookup.locator('.receipt-view')).toHaveCount(0);
    await lookup.getByRole('button',{name:bn?'পেমেন্টের সমস্যা জানান':'Report a payment issue'}).click();

    await expect(page).toHaveURL(/action=incident(?:&|$)/);
    await expect(page.getByTestId('user1-synthetic-workspace')).toHaveCount(0);
  }
});

test('guest navigation has no notification bell and keeps contextual payment choices in the modal', async ({page}) => {
  await page.goto('/?action=head_catalogue');
  // The logged-out shell must not advertise account notifications.
  await expect(page.locator('.citizen-header__notification')).toHaveCount(0);
  await expect(page.locator('.citizen-corner--top-right')).toHaveCount(0);
  await page.getByRole('button',{name:'Pay — select payment type'}).click();
  // Guests launch the original payment modal directly; only signed-in accounts see the two-option popover.
  const services=page.getByRole('dialog',{name:'Pay Tax'});
  await enterTaxPayService(services, 'OTHER_TAX_PAYMENT');
  await expect(page).toHaveURL(/action=head_catalogue/);
  await expect(services.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  await expect(services.locator('.taxpay-modal__subtitle')).toContainText('Other Tax Payment');
  await page.reload();
  await expect(page.getByRole('dialog',{name:'Pay Tax'})).toHaveCount(0);
  await expect(page.locator('.citizen-header__notification')).toHaveCount(0);
});

test('taxpayer desktop rail keeps compact primary navigation and its menu routes',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Desktop sidebar is presented above 900px');
  await page.setViewportSize({width:1600,height:900});
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  const rail=page.getByRole('complementary',{name:'Taxpayer desktop navigation'});
  const pay=rail.getByRole('button',{name:'Pay Tax menu'});
  await expect(pay).toBeVisible();
  await expect(pay).toContainText('Pay tax');
  await expect(page.locator('.citizen-pay')).toBeHidden();
  await expect(rail.getByRole('button',{name:'Overview',exact:true})).toHaveCSS('font-size','16px');
  await expect(rail.getByRole('button',{name:'Overview',exact:true})).toHaveCSS('min-height','44px');
  await expect(rail.getByRole('button',{name:'Overview',exact:true})).toHaveCSS('box-shadow','none');
  await expect(rail.locator('.taxpayer-reference-links > button')).toHaveCount(6);
  await expect(rail.locator('.taxpayer-reference-links > button').nth(1)).toHaveText('Beneficiaries');
  const bottom=rail.locator('.taxpayer-reference-rail-bottom');
  await expect(bottom.getByRole('button')).toHaveCount(4);
  await expect(bottom.getByRole('button').first()).toHaveText('Profile');
  await expect(bottom.getByRole('button').last()).toHaveText('Exit workspace');
  for(const [label,route] of [
    ['Beneficiaries','beneficiaries'],['Activity','history'],['Tax ledger','ledger'],['Notifications','account_notifications']
  ] as const){
    await rail.getByRole('button',{name:label,exact:true}).click();
    await expect(page).toHaveURL(new RegExp('action='+route+'(?:&|$)'));
    await expect(page.locator('main h1').first()).toBeVisible();
  }
  // Activity stays a single primary destination. The approved compact rail does not add a second navigation level.
  await rail.getByRole('button',{name:'Activity',exact:true}).click();
  await expect(page).toHaveURL(/action=history(?:&|$)/);
  await bottom.getByRole('button',{name:'Profile',exact:true}).click();
  await expect(page).toHaveURL(/action=account_profile(?:&|$)/);
  await expect(page.getByRole('heading',{name:'Profile',exact:true,level:1})).toBeVisible();
  await expect(rail.getByRole('button',{name:'Help',exact:true})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Guest Income Tax Payment'})).toHaveCount(0);
  await expect(rail.getByRole('button',{name:'Payment services',exact:true})).toHaveCount(0);
  await expect(rail.getByRole('button',{name:'Payment guide',exact:true})).toHaveCount(0);
  await pay.click();
  await rail.getByRole('menuitem',{name:'Pay income tax',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Pay Tax'})).toBeVisible();
});

test('desktop sidebar Pay Tax action opens service choice then the embedded payment form',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Wide desktop payment-entry check');
  await page.setViewportSize({width:1600,height:900});
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  const rail=page.getByRole('complementary',{name:'Taxpayer desktop navigation'});
  await rail.getByRole('button',{name:'Pay Tax menu'}).click();
   await rail.getByRole('menuitem',{name:'Pay income tax',exact:true}).click();
  const services=page.getByRole('dialog',{name:'Pay Tax'});
  await enterTaxPayService(services, 'TAX_WITH_RETURN');
  await expect(page).toHaveURL(/action=taxpayer_home/);
  await expect(services.locator('.payment-form-section')).toHaveCount(1);
  await expect(services.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  // The rail remains mounted underneath the modal, not focusable in it.
  const backgroundRail=page.locator('.taxpayer-reference-rail');
  await expect(backgroundRail).toBeVisible();
  await expect(rail).toHaveCount(0);
  // The existing sidebar Pay action stays mounted beneath the modal.
  // Its global floating duplicate remains hidden by the approved desktop CSS.
  await expect(backgroundRail.locator('.taxpayer-reference-main-action')).toBeVisible();
  await expect(page.locator('.citizen-pay')).toBeHidden();
});

test('desktop guest account access keeps the existing payment type chooser',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Desktop rail starts at 1440px');
  await page.setViewportSize({width:1600,height:900});
  await page.goto('/?action=secure_workspace');
  const rail=page.getByRole('complementary',{name:'Taxpayer desktop navigation'});
  await expect(rail).toBeVisible();
  await expect(rail.locator('.taxpayer-reference-main-action')).toHaveCount(0);
  await page.getByRole('button',{name:'Pay — select payment type'}).click();
  await expect(page.getByRole('dialog',{name:'Pay Tax'})).toBeVisible();
  await expect(page).toHaveURL(/action=secure_workspace/);
});

test('taxpayer mobile menu and payment action link to the correct routes in both languages',async({page},info)=>{
  test.skip(info.project.name!=='mobile-375','Mobile navigation at 375px');
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  const open=()=>page.getByRole('button',{name:'Open menu'}).first().click();
  await open();
  await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'Activity'}).click();
  await expect(page).toHaveURL(/action=history/);
  await open();
  await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'Tax Ledger'}).click();
  await expect(page).toHaveURL(/action=ledger/);
  await page.getByRole('button',{name:'Pay — select payment type'}).click();
  await page.getByRole('menuitem',{name:'Pay income tax',exact:true}).click();
  const services=page.getByRole('dialog',{name:'Pay Tax'});
  await enterTaxPayService(services, 'TAX_WITH_RETURN');
  // Payment services remain reachable through the Pay action without adding duplicate menu items.
  await expect(page).toHaveURL(/action=ledger/);
  await expect(services.locator('.payment-form-section')).toHaveCount(1);
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await open();
  await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'বাংলা'}).click();
  await page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('button',{name:'বিজ্ঞপ্তি',exact:true}).click();
  await expect(page).toHaveURL(/action=account_notifications/);
  await expect(page.locator('main h1').first()).toContainText('বিজ্ঞপ্তি');
});

test('taxpayer mobile menu matches the compact desktop destinations and keeps exit last',async({page},info)=>{
  test.skip(info.project.name!=='mobile-375','Compact taxpayer menu is exercised at 375px');
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  const destinations=[
    ['Overview','taxpayer_home'],['Activity','history'],['Tax ledger','ledger'],
    ['Notifications','account_notifications'],['Profile','account_profile'],
    ['Profile settings','account_settings'],['Payment services','services'],['Tax journey','journey']
  ] as const;
  for(const [label,route] of destinations){
    await page.getByRole('button',{name:'Open menu'}).first().click();
    const dialog=page.getByRole('dialog',{name:'Services & menu'});
    await expect(dialog.locator('.citizen-dialog__link:visible')).toHaveCount(13);
    await expect(dialog.getByRole('button',{name:'Travel tax',exact:true})).toBeVisible();
    await expect(dialog.getByRole('button',{name:'Gift tax',exact:true})).toBeVisible();
    await expect(dialog.getByRole('button',{name:'Tax credit certificates'})).toBeVisible();
    await expect(dialog.getByRole('button',{name:'Correction Requests'})).toHaveCount(0);
    await expect(dialog.getByRole('button',{name:'Beneficiaries'})).toBeVisible();
    await expect(dialog.getByRole('button',{name:'Payment services'})).toBeVisible();
    await expect(dialog.getByRole('button',{name:'Help'})).toHaveCount(0);
    await expect(dialog.getByRole('button',{name:'Profile settings'})).toBeVisible();
    await dialog.getByRole('button',{name:label,exact:true}).first().click();
    await expect(page).toHaveURL(new RegExp('action='+route+'(?:&|$)'));
    await expect(page.locator('main h1').first()).toBeVisible();
  }
  await page.getByRole('button',{name:'Open menu'}).first().click();
  const dialog=page.getByRole('dialog',{name:'Services & menu'});
  await expect(dialog.locator('.citizen-dialog__account button').last()).toHaveText('Exit workspace');
  await dialog.getByRole('button',{name:'Exit workspace'}).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
});

test('unknown destination falls back to Home without leaving an incorrect URL',async({page})=>{
  await page.goto('/?action=missing_destination');
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page).toHaveURL(/action=home-2/);
});

test('a sample taxpayer preview restores only its own browser-history entry',async({page})=>{
  await page.goto('/?action=taxpayer_home');
  await expect(page.getByRole('heading',{name:'Private taxpayer workspace'})).toHaveCount(0);
  await expect(page.locator('#public-home-title')).toBeVisible();
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  // The preview is not account authentication or a transferable URL credential.
  await page.goto('/?action=ledger');
  await expect(page.getByRole('heading',{name:'Private taxpayer workspace'})).toHaveCount(0);
  await expect(page.locator('#public-home-title')).toBeVisible();
});

test('TaxPay rejects Office Management destinations at every direct route entry',async({page})=>{
  const routes=['officer_home','taxpayer_360','payment_search','correction_queue','case_management',
    'incident_investigation','offline_evidence','audit_trail','intelligence','monitoring'];
  for(const route of routes){
    await page.goto('/?action='+route);
    await expect(page).toHaveURL(/action=home-2(?:&|$)/);
    await expect(page.getByTestId('home2-root')).toBeVisible();
    await expect(page.locator('header.bg-emerald-950')).toHaveCount(0);
    await expect(page.getByRole('heading',{name:'Officer review inbox'})).toHaveCount(0);
  }
});

test('Taxpayer receipt inspection is modal, preserves its deep link and returns to activity',async({page},info)=>{
  // The approved desktop reference rail appears at >=1440px, not at 1280px.
  if(info.project.name==='desktop-1280') await page.setViewportSize({width:1600,height:900});
  await page.goto('/?action=history');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await page.getByRole('button',{name:'Activity',exact:true}).first().click();
  await expect(page).toHaveURL(/action=history/);
  if(page.viewportSize()!.width >= 1440){
    await expect(page.getByRole('complementary',{name:'Taxpayer desktop navigation'})).toBeVisible();
  }
  const row=page.locator('tr[data-clickable-row="true"]:visible,.taxpay-mobile-table-card[role="button"]:visible').first();
  await expect(row).toBeVisible();
  await row.click();
  await expect(page).toHaveURL(/action=payment_details&returnTo=history/);
  await expect(page.getByRole('dialog',{name:'Payment receipt details'}).locator('.receipt-view--embedded')).toBeVisible();
  await expect(page).toHaveURL(/demoReceipt=rcpt-101/);
  await page.reload();
  const modal = page.getByRole('dialog',{name:'Payment receipt details'});
  await expect(modal.locator('.receipt-view--embedded')).toContainText('AC-2025-09-DEMO-REF-001');
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await modal.getByRole('button',{name:'Close modal'}).click();
  await expect(page).toHaveURL(/action=history/);
  await expect(page.getByRole('heading',{name:'Payments & activity'})).toBeVisible();
});

test('ontology choices are keyboard-operable',async({page})=>{
  await page.goto('/?action=ontology');
  const payer=page.getByRole('button',{name:/Payer \(Ortho-prodan-kari\)/});
  await expect(payer).toHaveAttribute('aria-pressed','false');
  await payer.focus();
  await page.keyboard.press('Space');
  await expect(payer).toHaveAttribute('aria-pressed','true');
});

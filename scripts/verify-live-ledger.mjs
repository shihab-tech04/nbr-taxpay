import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.TAXPAY_LIVE_URL||'');
assert.equal(base.origin,'https://shihab-tech04.github.io');assert.equal(base.pathname,'/nbr-taxpay/');
await mkdir('test-results',{recursive:true});
const route=(action,lang='en')=>{const u=new URL(base);u.searchParams.set('action',action);u.searchParams.set('lang',lang);return u.href;};
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
 // At 1440px and wider the approved taxpayer shell moves its header controls
 // into the desktop rail. Keep language acceptance on the actual visible UI
 // across every layout instead of assuming the old header remains mounted.
 const languageToggle=page.locator([
  'button.citizen-language:visible',
  'button.citizen-dialog-language:visible',
  '.taxpayer-reference-rail-bottom button:nth-child(2):visible'
 ].join(',')).first();
 let initialLanguage=null;
 let runError=null;
 const visibleLanguage=async()=>{
  const label=(await languageToggle.innerText()).replace(/\s+/g,' ').trim();
  if(label==='EN'||label==='English'||label.endsWith('English'))return 'bn';
  if(label.includes('বাংলা'))return 'en';
  throw new Error(`Unexpected published language control label: ${label}`);
 };
 const setLanguage=async lang=>{
  if(await visibleLanguage()===lang)return;
  const saved=page.waitForResponse(async response=>{
   const request=response.request();
   if(request.method()!=='POST'||!request.url().endsWith('/functions/v1/taxpay-guest-beneficiaries'))return false;
   try{const body=request.postDataJSON();return body.action==='demo-settings'&&body.key==='language'&&body.value===lang;}catch{return false;}
  },{timeout:20000});
  void saved.catch(()=>undefined);
  await languageToggle.click();
  const response=await saved;
  assert.ok(response.ok(),`The saved ${lang} profile preference was not accepted (${response.status()}).`);
  const payload=await response.json().catch(()=>null);
  assert.equal(payload?.success,true,`The saved ${lang} profile preference was not confirmed.`);
  await expect.poll(visibleLanguage,{timeout:10000}).toBe(lang);
 };
 // Isolate the unrelated preview notice list so the ledger check cannot render
 // recipient notices; all account/ledger reads remain real owner-scoped responses.
 await page.route('**/functions/v1/taxpay-guest-beneficiaries',async r=>{
  let input;try{input=r.request().method()==='POST'?r.request().postDataJSON():null;}catch{}
  if(['received-notices-unread','received-notices-list'].includes(input?.action))
   return r.fulfill({json:{success:true,data:{items:[],total:0,offset:input.offset,limit:input.limit,hasMore:false}}});
  return r.fallback();
 });
 try{
  await page.goto(route('taxpayer_login'),{waitUntil:'domcontentloaded',timeout:45000});
  const dialog=page.getByRole('dialog',{name:'Sign In To Your Sohojkor Account'});
  await expect(dialog).toBeVisible({timeout:30000});
  await dialog.getByRole('textbox',{name:'User ID'}).fill('user1');
  await dialog.getByLabel('Password',{exact:true}).fill('user1');
  await dialog.getByRole('button',{name:'Sign In',exact:true}).click();
  const otp=dialog.getByTestId('demo-otp-input');
  await expect.poll(async()=>await otp.isVisible().catch(()=>false)||/action=taxpayer_home/.test(page.url()),{timeout:20000}).toBe(true);
  if(await otp.isVisible().catch(()=>false)){await otp.fill('111111');await dialog.getByRole('button',{name:'Verify code'}).click();}
  await expect(page).toHaveURL(/action=taxpayer_home/,{timeout:30000});
  await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible({timeout:30000});
  const workspace=page.getByTestId('user1-synthetic-workspace');
  await page.goto(route('ledger','en'),{waitUntil:'domcontentloaded',timeout:45000});
  await expect(workspace).toHaveAttribute('data-payment-source-state','ready',{timeout:60000});
  // Start acceptance at the top of the ledger page so guest-only compact-header
  // state from the login redirect cannot hide the account language control.
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForTimeout(200);
  const languageControlCount=await page.locator('button.citizen-language').count();
  const navigationState=await page.evaluate(()=>({
   action:new URL(location.href).searchParams.get('action'),
   viewportWidth:window.innerWidth,
   headerCount:document.querySelectorAll('.citizen-header').length,
   headerClass:document.querySelector('.citizen-header')?.className??null,
   headerDisplay:document.querySelector('.citizen-header')?getComputedStyle(document.querySelector('.citizen-header')).display:null,
   headerVisibility:document.querySelector('.citizen-header')?getComputedStyle(document.querySelector('.citizen-header')).visibility:null,
   headerRects:document.querySelector('.citizen-header')?.getClientRects().length??0,
   languageControlCount:document.querySelectorAll('button.citizen-language').length,
   desktopRailDisplay:document.querySelector('.taxpayer-reference-rail')?getComputedStyle(document.querySelector('.taxpayer-reference-rail')).display:null,
   desktopRailLanguageButtonCount:document.querySelectorAll('.taxpayer-reference-rail-bottom button:nth-child(2)').length,
   languageControls:[...document.querySelectorAll('button.citizen-language')].map(el=>{
    const chain=[];for(let node=el;node&&node!==document.documentElement;node=node.parentElement){
     const style=getComputedStyle(node);chain.push({tag:node.tagName,className:typeof node.className==='string'?node.className:'',display:style.display,visibility:style.visibility,rects:node.getClientRects().length});
    }
    return {className:el.className,display:getComputedStyle(el).display,visibility:getComputedStyle(el).visibility,hasClientRect:el.getClientRects().length>0,chain};
   }),
   workspaceCount:document.querySelectorAll('[data-testid="user1-synthetic-workspace"]').length,
   ledgerCount:document.querySelectorAll('[data-testid="event-tax-ledger"]').length,
   overlayCount:document.querySelectorAll('.citizen-overlay').length,
   scrollY:window.scrollY
  }));
  console.log(`R11_NAV_DIAGNOSTICS ${JSON.stringify(navigationState)}`);
  assert.ok(languageControlCount>0,`R11 language preference control is absent after ledger load: ${JSON.stringify(navigationState)}`);
  await expect(languageToggle).toBeVisible({timeout:20000});
  initialLanguage=await visibleLanguage();
  for(const lang of ['en','bn']){
   await page.setViewportSize({width:1280,height:900});
   // Exercise the approved visible language control and confirm the preference
   // through the real profile endpoint; never overwrite browser storage directly.
   await setLanguage(lang);
   const panel=page.getByTestId('event-tax-ledger'),table=panel.getByTestId('event-ledger-table'),scroller=table.locator('..');
   await expect(panel).toBeVisible({timeout:30000});
   await expect(panel.getByText(lang==='bn'?'নথিভুক্ত লেজার কার্যক্রম':'Recorded ledger activity',{exact:true})).toBeVisible();
   await expect(table).toBeVisible();
   const rows=table.locator('tbody tr');
   await expect.poll(()=>rows.count(),{timeout:30000}).toBeGreaterThan(0);
   // Recorded simulation payment alone must not be projected as official credit.
   await expect(table.locator('tbody [data-column-key="credit"]').first()).toHaveText('—');
   await expect(table.locator('tbody [data-column-key="balance"]').first()).toHaveText('—');
   for(const width of [768,1024,1280,1440,1920]){
    await page.setViewportSize({width,height:900});
    for(const factor of [0,.5,1]){
     const b=await scroller.evaluate((el,f)=>{
      el.scrollLeft=(el.scrollWidth-el.clientWidth)*f;
      const v=el.getBoundingClientRect();
      const bounds=(sel)=>{const e=el.querySelector(sel),r=e.getBoundingClientRect();return {left:r.left,right:r.right,position:getComputedStyle(e).position};};
      const h={},row={};for(const k of ['event','credit','balance']){h[k]=bounds('thead [data-column-key="'+k+'"]');row[k]=bounds('tbody [data-column-key="'+k+'"]');}
      return {left:v.left,right:v.right,scroll:el.scrollWidth,client:el.clientWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,h,row};
     },factor);
     assert.ok(b.overflow<=2,JSON.stringify({lang,width,factor,b}));
     assert.ok(b.scroll>b.client,'ledger must retain own scroll area');
     for(const cells of [b.h,b.row]){
      for(const k of ['event','credit','balance']){assert.equal(cells[k].position,'sticky');assert.ok(cells[k].left>=b.left-2&&cells[k].right<=b.right+2,JSON.stringify({lang,width,factor,k,b}));}
      assert.ok(cells.event.right<=cells.credit.left+2&&cells.credit.right<=cells.balance.left+2,JSON.stringify({lang,width,factor,b}));
     }
    }
    await page.screenshot({path:'test-results/live-ledger-'+lang+'-'+width+'.png',animations:'disabled'});
   }
   const first=rows.first().locator('[data-column-key="event"] button');
   await first.click();await expect(page.getByTestId('tax-event-details')).toBeVisible();
   await expect(page.getByTestId('tax-event-details')).toContainText(lang==='bn'?'উৎস সিস্টেম':'Source system');
   await page.keyboard.press('Escape');await expect(page.getByTestId('tax-event-details')).toHaveCount(0);
   // The current hosted account has no explicit statutory source section; do not invent one.
   // If a source later supplies one, exercise the actual published tooltip.
   const infos=table.getByTestId('ledger-law-info'),count=await infos.count();
   if(count){await infos.first().scrollIntoViewIfNeeded();await infos.first().focus();await expect(page.getByTestId('ledger-law-tooltip')).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByTestId('ledger-law-tooltip')).toHaveCount(0);}
   else console.log('PASS '+lang+' no fabricated legal section on source records lacking it; explicit-section tooltip covered by existing disposable component matrix.');
   for(const width of [320,375,390]){
    await page.setViewportSize({width,height:800});
    await expect(table).toBeHidden();
    const card=panel.locator('.taxpay-mobile-table-card').first();
    await expect(card).toBeVisible();
    await expect(card).toContainText(lang==='bn'?'নথিভুক্ত পরিমাণ':'Recorded amount');
    await expect(card).toContainText(lang==='bn'?'ব্যালেন্সের প্রভাব':'Effect on balance');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2);
    await card.getByRole('button').first().click();await expect(page.getByTestId('tax-event-details')).toBeVisible();
    await page.screenshot({path:'test-results/live-ledger-'+lang+'-'+width+'.png',animations:'disabled'});
    await page.keyboard.press('Escape');await expect(page.getByTestId('tax-event-details')).toHaveCount(0);
   }
   console.log('PASS '+lang+' real published account ledger: desktop pinned header/body, scroll geometry, mobile cards, details and no unsupported official credit.');
  }
 }catch(e){runError=e;await page.screenshot({path:'test-results/live-ledger-failure.png',fullPage:true}).catch(()=>{});}
 finally{
  // User1's profile is shared with other production smoke checks. Restore the
  // exact saved preference before closing the tab, including on assertion failure.
  try{
   if(initialLanguage){
    await page.setViewportSize({width:1280,height:900});
    await expect(languageToggle).toBeVisible({timeout:10000});
    await setLanguage(initialLanguage);
    assert.equal(await visibleLanguage(),initialLanguage,'The original saved User1 language must be restored.');
   }
  }catch(restoreError){
   runError=runError?new AggregateError([runError,restoreError],'Ledger checks failed and the original profile language could not be restored.'):new Error('The original User1 profile language could not be restored.',{cause:restoreError});
   await page.screenshot({path:'test-results/live-ledger-language-restore-failure.png',fullPage:true}).catch(()=>{});
  }
  await page.close();
 }
 if(runError)throw runError;
}finally{await browser.close();}

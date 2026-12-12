import { setWorkspaceLanguage } from './workspace-language';
import {test,expect} from '@playwright/test';

/** Exercises the real preview sign-out UI and pending-setting flush.
 * Only HTTP is intercepted; no hosted account data is mutated. */
test('failed preference write keeps profile signed in, retries, and restores saved Bangla after relogin',async({page})=>{
  const cap='A'.repeat(43);
  const sid='00000000-0000-4000-8000-000000009009';
  let persistedLanguage:'en'|'bn'='en';
  let rejectSettingWrites=true;
  let failureCount=0;
  await page.route('**/auth/v1/user',route=>route.fulfill({status:401,contentType:'application/json',body:'{}'}));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
    const request=route.request().postDataJSON() as Record<string,unknown>;
    const action=request.action;
    if(action==='demo-settings'&&request.key==='language'&&rejectSettingWrites){
      failureCount++;
      return route.fulfill({status:503,contentType:'application/json',
        body:JSON.stringify({success:false,code:'SERVICE_UNAVAILABLE'})});
    }
    let data:unknown;
    if(action==='demo-login'){
      if(request.userId!=='user9'||request.password!=='user9')
        return route.fulfill({status:401,contentType:'application/json',
          body:JSON.stringify({success:false,code:'INVALID_DEMO_LOGIN'})});
      data={profileId:'user9',capability:cap,paymentSessionId:sid,
        language:persistedLanguage,selectedListId:null};
    }else if(action==='demo-settings'){
      if(request.key==='language')persistedLanguage=request.value as 'en'|'bn';
      data={language:persistedLanguage,selectedListId:null,paymentSessionId:sid};
    }else if(action==='lists'||action==='people'){data=[];}
    else if(action==='open'){data={active:true};}
    else return route.fulfill({status:404,contentType:'application/json',
      body:JSON.stringify({success:false,code:'NOT_FOUND'})});
    return route.fulfill({status:200,contentType:'application/json',
      body:JSON.stringify({success:true,data})});
  });

  await page.goto('/?action=taxpayer_login');
  await page.getByRole('textbox',{name:'User ID'}).fill('user9');
  await page.getByLabel('Password',{exact:true}).fill('user9');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=taxpayer_home/);

  await page.goto('/?action=account_settings');
  await page.locator('#taxpay-demo-language').selectOption('bn');
  await page.locator('#main-content').getByRole('button',{name:'লগআউট',exact:true}).click();
  await expect.poll(()=>failureCount).toBeGreaterThanOrEqual(2);
  await expect(page.getByText('আপনার ভাষা বা তালিকার পরিবর্তন সংরক্ষিত হয়নি। আবার লগআউট করুন।')).toBeVisible();
  await expect(page).toHaveURL(/action=account_settings/);
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');

  rejectSettingWrites=false;
  await page.locator('#main-content').getByRole('button',{name:'লগআউট',exact:true}).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBeNull();
  expect(persistedLanguage).toBe('bn');
  await page.goto('/?action=taxpayer_login');
  await page.getByRole('textbox',{name:'User ID'}).fill('user9');
  await page.getByLabel('Password',{exact:true}).fill('user9');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang','bn');

  // The approved desktop rail must also await SQL preference confirmation.
  rejectSettingWrites=true;
  await page.locator('.taxpayer-reference-rail-bottom').getByRole('button',{name:/ভাষা/}).click();
  await page.locator('.taxpayer-reference-rail-bottom').getByRole('button',{name:'Log out',exact:true}).click();
  await expect(page.locator('.taxpayer-reference-rail-bottom').getByRole('alert'))
    .toContainText('Retry logging out');
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
  rejectSettingWrites=false;
  await page.locator('.taxpayer-reference-rail-bottom').getByRole('button',{name:'Log out',exact:true}).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  expect(persistedLanguage).toBe('en');

  // Home 2 is the approved signed-in public shell. Its language switch and
  // dashboard entry must preserve the pending preference until sign-out retries.
  await page.goto('/?action=taxpayer_login');
  await page.getByRole('textbox',{name:'User ID'}).fill('user9');
  await page.getByLabel('Password',{exact:true}).fill('user9');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
  await page.goto('/?action=landing');
  rejectSettingWrites=true;
  const home2Header=page.getByRole('banner');
  await setWorkspaceLanguage(page,'bn');
  await expect(page.getByTestId('home2-root')).toHaveAttribute('lang','bn');
  await home2Header.getByRole('button',{name:'ড্যাশবোর্ড',exact:true}).click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  // A signed-in preview must enter its own dashboard directly, not the
  // unsigned local review workspace; assert the account remains bound.
  await expect(page.getByRole('heading',{name:'আপনার করের সারসংক্ষেপ',level:1,exact:true})).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
  const rail=page.locator('.taxpayer-reference-rail-bottom');
  const logout=rail.getByRole('button',{name:'লগআউট',exact:true});
  await logout.click();
  await expect(rail.getByRole('alert')).toContainText('আবার লগআউট করুন');
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
  rejectSettingWrites=false;
  await logout.click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  expect(persistedLanguage).toBe('bn');
});

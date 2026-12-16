import { testLoginTin } from '../testLoginTin';
import {test,expect} from '@playwright/test';

/** Exercises the real preview sign-out UI and pending-setting flush.
 * Only HTTP is intercepted; no hosted account data is mutated. */
test('failed preference write keeps profile signed in, retries, and restores saved Bangla after relogin',async({page})=>{
  test.setTimeout(90_000);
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
  await page.locator('#taxpayer-login-user-id').fill(testLoginTin('user9'));
  await expect(page.locator('#taxpayer-login-user-id')).toHaveValue(testLoginTin('user9'));
  await page.getByLabel('Password',{exact:true}).fill('user9');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=taxpayer_home/);

  const railBottom = page.locator('.taxpayer-reference-rail-bottom');
  const isDesktopRail = (page.viewportSize()?.width ?? 1280) >= 901;
  if (isDesktopRail) {
    await expect(railBottom).toBeVisible();
    await railBottom.getByRole('button',{name:/Language/}).click();
    await railBottom.getByRole('button',{name:'লগআউট',exact:true}).click();
    await expect.poll(()=>failureCount).toBeGreaterThanOrEqual(2);
    await expect(railBottom.getByRole('alert')).toContainText(/আবার লগআউট করুন|আবার লগআউট করার চেষ্টা করুন/);
    await expect(page).toHaveURL(/action=taxpayer_home/);
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
    rejectSettingWrites=false;
    await railBottom.getByRole('button',{name:'লগআউট',exact:true}).click();
  } else {
    await page.locator('[data-mobile-dock-more="true"]').click();
    await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'বাংলা',exact:true}).click();
    const bnSheet=page.getByRole('dialog',{name:'সেবা ও মেনু'});
    await bnSheet.getByRole('button',{name:'লগআউট',exact:true}).click();
    await expect.poll(()=>failureCount).toBeGreaterThanOrEqual(2);
    await expect(bnSheet.getByRole('alert')).toContainText(/আবার লগআউট করুন|আবার লগআউট করার চেষ্টা করুন/);
    await expect(page).toHaveURL(/action=taxpayer_home/);
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
    rejectSettingWrites=false;
    await bnSheet.getByRole('button',{name:'লগআউট',exact:true}).click();
  }
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBeNull();
  expect(persistedLanguage).toBe('bn');
  await page.goto('/?action=taxpayer_login');
  await page.locator('#taxpayer-login-user-id').fill(testLoginTin('user9'));
  await expect(page.locator('#taxpayer-login-user-id')).toHaveValue(testLoginTin('user9'));
  await page.getByLabel('Password',{exact:true}).fill('user9');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang','bn');

  // The approved desktop rail and mobile More menu must both await SQL preference confirmation.
  rejectSettingWrites=true;
  if (isDesktopRail) {
    await expect(railBottom).toBeVisible();
    await railBottom.getByRole('button',{name:/ভাষা/}).click();
    await railBottom.getByRole('button',{name:'Log out',exact:true}).click();
    await expect(railBottom.getByRole('alert')).toContainText('Retry logging out');
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
    rejectSettingWrites=false;
    await railBottom.getByRole('button',{name:'Log out',exact:true}).click();
  } else {
    await page.locator('[data-mobile-dock-more="true"]').click();
    const bnSheet=page.getByRole('dialog',{name:'সেবা ও মেনু'});
    await bnSheet.getByRole('button',{name:'English',exact:true}).click();
    const enSheet=page.getByRole('dialog',{name:'Services & menu'});
    await enSheet.getByRole('button',{name:'Log out',exact:true}).click();
    await expect(enSheet.getByRole('alert')).toContainText('Retry logging out');
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
    rejectSettingWrites=false;
    await enSheet.getByRole('button',{name:'Log out',exact:true}).click();
  }
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  expect(persistedLanguage).toBe('en');

  // Home 2 is the approved signed-in public shell. Its language switch and
  // dashboard entry must preserve the pending preference until sign-out retries.
  await page.goto('/?action=taxpayer_login');
  await page.locator('#taxpayer-login-user-id').fill(testLoginTin('user9'));
  await expect(page.locator('#taxpayer-login-user-id')).toHaveValue(testLoginTin('user9'));
  await page.getByLabel('Password',{exact:true}).fill('user9');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
  await page.goto('/?action=landing');
  const home2Header=page.getByRole('banner');
  await home2Header.getByRole('button',{name:'Dashboard',exact:true}).click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  rejectSettingWrites=true;
  if (isDesktopRail) {
    const rail=page.locator('.taxpayer-reference-rail-bottom');
    await rail.getByRole('button',{name:/Language/}).click();
    await expect(page.getByRole('heading',{name:'আপনার করের সারসংক্ষেপ',level:1,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
    const logout=rail.getByRole('button',{name:'লগআউট',exact:true});
    await logout.click();
    await expect(rail.getByRole('alert')).toContainText('আবার লগআউট করুন');
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
    rejectSettingWrites=false;
    await logout.click();
  } else {
    await page.locator('[data-mobile-dock-more="true"]').click();
    const enSheet=page.getByRole('dialog',{name:'Services & menu'});
    await enSheet.getByRole('button',{name:'বাংলা',exact:true}).click();
    const bnSheet=page.getByRole('dialog',{name:'সেবা ও মেনু'});
    await bnSheet.getByRole('button',{name:'বন্ধ করুন'}).click();
    await expect(page.getByRole('heading',{name:'আপনার করের সারসংক্ষেপ',level:1,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
    await page.locator('[data-mobile-dock-more="true"]').click();
    const retrySheet=page.getByRole('dialog',{name:'সেবা ও মেনু'});
    const logout=retrySheet.getByRole('button',{name:'লগআউট',exact:true});
    await logout.click();
    await expect(retrySheet.getByRole('alert')).toContainText(/আবার লগআউট করুন|আবার লগআউট করার চেষ্টা করুন/);
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user9');
    rejectSettingWrites=false;
    await logout.click();
  }
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  expect(persistedLanguage).toBe('bn');
});

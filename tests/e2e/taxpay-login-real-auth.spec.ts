import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import { expect, test } from '@playwright/test';

test('a User ID popup session never creates a Supabase authenticated user',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Backend isolation is viewport-independent');
  const calls:string[]=[];
  // Public user-ID previews use the demo Edge capability, never Auth. This
  // disconnected test mocks that endpoint rather than calling production.
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
    const body=route.request().postDataJSON() as {action?:string;userId?:string};
    // The signed-in overview reads saved beneficiary lists for its new tag
    // breakdown and saved payment draft cards. Allow only read-only capability calls, never a second login,
    // account mutation, payment or a Supabase Auth grant.
    const settings={
      paymentSessionId:'00000000-0000-4000-8000-000000000002',
      language:'en',selectedListId:null,
    };
    let data:unknown;
    if(body.action==='demo-login'&&body.userId==='user2')
      data={...settings,profileId:'user2',capability:'E'.repeat(43)};
    else if(body.action==='demo-settings')data=settings;
    else if(body.action==='open')data={active:true};
    else if(body.action==='lists'||body.action==='people'||body.action==='payment-draft-list')data=[];
    else throw Error('Unexpected or non-read-only demo endpoint call: '+body.action);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
  });
  page.on('request',req=>{
    if(new URL(req.url()).hostname.endsWith('.supabase.co') && /\/auth\/v1\/token/.test(req.url()))
      calls.push(req.url());
  });
  await page.goto('/?action=taxpayer_login');
  await page.getByLabel('TIN',{exact:true}).fill(testLoginTin('user2'));
  await page.getByLabel('Password',{exact:true}).fill('user2');
  await page.getByRole('button',{name:'Login'}).click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await expect(page.getByText('User ID: user2')).toBeVisible();
  expect(calls).toEqual([]);
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('sb-')))).toEqual([]);
});

test('invalid ID and password cannot open a taxpayer profile',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','One validation case');
  await page.goto('/?action=taxpayer_login');
  await page.getByLabel('TIN',{exact:true}).fill('012345678901');
  await page.getByLabel('Password',{exact:true}).fill('administrator');
  await page.getByRole('button',{name:'Login'}).click();
  await expect(page.getByRole('alert')).toContainText('Incorrect TIN or password');
  await expect(page).toHaveURL(/action=taxpayer_login/);
  await page.goto('/?action=account_profile');
  await expect(page.getByRole('heading',{name:'Profile',exact:true,level:1})).toBeVisible();
  await expect(page.getByText('User ID: administrator')).toHaveCount(0);
  expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBeNull();
});

test('TaxPay retains a separate authenticated email access screen',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','One backend boundary check');
  await page.goto('/?action=secure_workspace');
  await expect(page.getByRole('heading',{name:'Secure Korbritto workspace'})).toBeVisible();
  await expect(page.locator('.office-auth')).toHaveCount(0);
});

// Exercise the real preview-session client against an intercepted backend, not
// production. A valid public demo code must never fabricate a saved profile.
for(const language of ['en','bn'] as const){
  test(`valid first demo code retains OTP and a readable backend error until a successful retry (${language})`,async({page})=>{
    const bn=language==='bn';
    await page.addInitScript(()=>localStorage.removeItem('korbritto.demo-login-otp.v1:user2'));
    const settings={paymentSessionId:'00000000-0000-4000-8000-000000000002',language,selectedListId:null};
    let attempts=0;
    const authGrants:string[]=[];
    page.on('request',request=>{if(/\/auth\/v1\/token/.test(new URL(request.url()).pathname))authGrants.push(request.url());});
    await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
      const body=route.request().postDataJSON() as {action?:string;userId?:string;password?:string};
      let data:unknown;
      if(body.action==='demo-login'){
        expect(body.userId).toBe('user2');
        expect(body.password).toBe('user2');
        attempts++;
        if(attempts===1)return route.fulfill({status:503,contentType:'application/json',body:'{"success":false,"code":"SERVICE_UNAVAILABLE"}'});
        data={...settings,profileId:'user2',capability:'E'.repeat(43)};
      }else if(body.action==='demo-settings')data=settings;
      else if(body.action==='open')data={active:true};
      else if(body.action==='lists'||body.action==='people'||body.action==='payment-draft-list')data=[];
      else throw Error('Unexpected preview endpoint action: '+body.action);
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
    });
    await page.goto('/?action=taxpayer_login&lang='+language);
    const dialog=page.getByRole('dialog');
    await dialog.locator('#taxpayer-login-user-id').fill(testLoginTin('user2'));
    await dialog.locator('#taxpayer-login-password').fill('user2');
    const submit=dialog.getByTestId('taxpayer-login-submit');
    await submit.click();
    const otp=dialog.getByTestId('demo-otp-input');
    await expect(otp).toBeVisible();
    await otp.fill('111111');
    await submit.click();
    const alert=dialog.locator('#taxpayer-login-error');
    await expect(alert).toHaveText(bn?'আপনার প্রোফাইল লোড করা যায়নি। আবার চেষ্টা করুন।':'Could not load your saved profile. Please retry.');
    await expect(otp).toHaveValue('111111');
    await expect(otp).toHaveAttribute('aria-invalid','false');
    await expect(otp).toHaveAttribute('aria-describedby','taxpayer-login-error');
    await expect(submit).toBeEnabled();
    await alert.scrollIntoViewIfNeeded();
    await expect.poll(async()=>dialog.evaluate(element=>{
      const input=element.querySelector('#taxpayer-login-demo-otp')!.getBoundingClientRect();
      const error=element.querySelector('#taxpayer-login-error')!.getBoundingClientRect();
      const footer=element.querySelector('.taxpay-modal__footer')!.getBoundingClientRect();
      const body=element.querySelector('.taxpay-modal__body')!.getBoundingClientRect();
      return error.top>=input.bottom+4 && error.bottom<=footer.top+1 && error.top>=body.top-1 && error.bottom<=body.bottom+1;
    })).toBe(true);
    expect(attempts).toBe(1);
    expect(await page.evaluate(()=>({profile:sessionStorage.getItem('taxpay-taxpayer-preview-user'),session:sessionStorage.getItem('korbritto.demo-profile-session.v1'),otp:localStorage.getItem('korbritto.demo-login-otp.v1:user2')}))).toEqual({profile:null,session:null,otp:null});
    await expect(page).toHaveURL(/action=taxpayer_login/);
    await submit.click();
    await expect(page).toHaveURL(/action=taxpayer_home/);
    expect(attempts).toBe(2);
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user2');
    expect(await page.evaluate(()=>localStorage.getItem('korbritto.demo-login-otp.v1:user2'))).toBe('complete');
    expect(authGrants).toEqual([]);
  });
}


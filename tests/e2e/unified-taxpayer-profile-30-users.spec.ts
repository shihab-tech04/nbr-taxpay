import {expect,test} from '@playwright/test';
import {DEMO_USERS,DEMO_USER_IDS} from '../../src/data/demoUsers';
import {demoTaxpayerFixtureForTin} from '../../src/data/demoTaxpayerCatalogue';
import {TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER} from '../../src/contracts/taxpayerProfileFieldLayout';

/** UI contract only: a mock preview capability keeps this test independent
 * of hosted SQL, Auth and any financial activity. Production ownership is
 * separately checked by the existing capability and RLS suites.
 */
async function openPreviewProfile(page:import('@playwright/test').Page,id:string,language:'en'|'bn'='en'){
  await page.goto('/?action=landing');
  await page.evaluate(({id,language})=>{
    sessionStorage.setItem('taxpay-taxpayer-preview-user',id);
    sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify({
      profileId:id,capability:'P'.repeat(43),language,
      selectedListId:null,paymentSessionId:'00000000-0000-4000-8000-000000000001'
    }));
  },{id,language});
  await page.goto('/?action=account_profile');
}

test('all 30 preview accounts use the exact same approved 24-field profile template',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Complete account parity matrix on desktop');
  test.setTimeout(180_000);
  const expected=TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER.map(([field])=>field);
  expect(expected.length).toBe(24);
  expect(new Set(expected).size).toBe(24);
  expect(expected).toContain('district');
  expect(expected).toContain('country');
  for(const id of DEMO_USER_IDS){
    await openPreviewProfile(page,id);
    const template=page.getByTestId('taxpayer-unified-profile-page');
    const profile=template.getByTestId('user1-taxpayer-profile');
    await expect(template.getByRole('heading',{name:'Taxpayer profile'})).toBeVisible();
    await expect(profile).toBeVisible();
    await expect(profile.getByText('Account: '+id)).toBeVisible();
    await expect(profile.locator('[data-profile-field="taxpayerName"]')).toContainText(DEMO_USERS[id].nameEn);
    const renderedFields=await profile.locator('[data-profile-field]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-profile-field')));
    expect(renderedFields,'exact same ordered 24 fields for '+id).toEqual(expected);
    expect(new Set(renderedFields).size).toBe(24);
    for(const card of ['profile-personal-card','profile-contact-card','profile-certificate-card']){
      await expect(profile.getByTestId(card)).toBeVisible();
    }
    await expect(profile.getByTestId('profile-jurisdiction-card')).toHaveCount(0);
    expect(await profile.getByTestId('user1-profile-summary').locator('[data-profile-field]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-profile-field')))).toEqual(['tinType','taxesZone','taxesRange','taxesCircle','registeredOn','lastLoginAt']);
    expect(await profile.getByTestId('profile-contact-card').locator('[data-profile-field]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-profile-field')))).toEqual(['mobileNumber','emailAddress','registeredAddress','currentAddress','district','country']);
    const fixture=demoTaxpayerFixtureForTin(DEMO_USERS[id].tin);
    if(!fixture)throw new Error('Missing fictional profile fixture for '+id);
    await expect(profile.locator('[data-profile-field="taxesCircle"]')).toContainText(fixture.jurisdiction.taxCircle);
    await expect(profile.locator('[data-profile-field="taxesZone"]')).toContainText(fixture.jurisdiction.taxZone);
    await expect(profile.locator('[data-profile-field="taxesRange"]')).toContainText(fixture.jurisdiction.taxRange);
    await expect(profile.locator('[data-profile-field="district"]')).toContainText('District');
    await expect(profile.locator('[data-profile-field="country"]')).toContainText('Country');
    await expect(profile).not.toContainText(/TIN Registration|Registration Card/);
    if(id!=='user1'){
      await expect(profile).not.toContainText(DEMO_USERS.user1.nameEn);
      await expect(profile.locator('[data-profile-field="tin"]')).toContainText('Not available');
      await expect(profile.getByRole('button',{name:'Copy TIN'})).toBeDisabled();
    }
  }
});

test('small screens and Bengali retain the identical profile grid without overflow',async({page},info)=>{
  test.skip(!['mobile-320','mobile-375'].includes(info.project.name),'320/375 mobile layouts');
  test.setTimeout(90_000);
  const expected=TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER.map(([field])=>field);
  for(const id of ['user1','user2','user15','user21','user28','user30'] as const){
    await openPreviewProfile(page,id,'bn');
    const template=page.getByTestId('taxpayer-unified-profile-page');
    const profile=template.getByTestId('user1-taxpayer-profile');
    await expect(template.getByRole('heading',{name:'করদাতা প্রোফাইল'})).toBeVisible();
    await expect(profile.getByText('অ্যাকাউন্ট: '+id)).toBeVisible();
    await expect(profile.locator('[data-profile-field="taxpayerName"]')).toContainText(DEMO_USERS[id].nameBn);
    await expect(profile.locator('[data-profile-field]')).toHaveCount(24);
    expect(await profile.locator('[data-profile-field]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-profile-field')))).toEqual(expected);
    await expect(profile.locator('[data-profile-field="taxesRange"]')).toContainText('কর রেঞ্জ');
    const fixture=demoTaxpayerFixtureForTin(DEMO_USERS[id].tin);
    if(!fixture)throw new Error('Missing fictional profile fixture for '+id);
    await expect(profile.locator('[data-profile-field="taxesCircle"]')).toContainText(fixture.jurisdiction.taxCircle);
    await expect(profile.locator('[data-profile-field="taxesZone"]')).toContainText(fixture.jurisdiction.taxZone);
    await expect(profile.locator('[data-profile-field="taxesRange"]')).toContainText(fixture.jurisdiction.taxRange);
    await expect(profile.locator('[data-profile-field="district"]')).toContainText('জেলা');
    await expect(profile.locator('[data-profile-field="country"]')).toContainText('দেশ');
    await expect(profile).not.toContainText(/টিআইএন নিবন্ধন|নিবন্ধন কার্ড/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),
      'no horizontal overflow: '+id).toBeLessThanOrEqual(2);
  }
});

test('unsupported preview profile IDs fail closed without rendering user1 profile',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Verify boundary once on desktop');
  for(const badId of ['user0','user31']){
    await page.goto('/?action=landing');
    await page.evaluate(id=>{
      sessionStorage.setItem('taxpay-taxpayer-preview-user',id);
    },badId);
    await page.goto('/?action=account_profile');
    await expect(page.getByTestId('taxpayer-unified-profile-page')).toHaveCount(0);
    await expect(page.getByTestId('user1-taxpayer-profile')).toHaveCount(0);
  }
});

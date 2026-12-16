import {expect,test} from '@playwright/test';
import {DEMO_USERS,DEMO_USER_IDS} from '../../src/data/demoUsers';
import {demoTaxpayerFixtureForTin} from '../../src/data/demoTaxpayerCatalogue';
import {TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER} from '../../src/contracts/taxpayerProfileFieldLayout';

/** UI contract only: a mock preview capability keeps this test independent
 * of hosted SQL, Auth and any financial activity. Production ownership is
 * separately checked by the existing capability and RLS suites.
 */
async function openPreviewProfile(page:import('@playwright/test').Page,id:string,language:'en'|'bn'='en'){
  if(!page.url().startsWith('http'))await page.goto('/?action=landing');
  await page.evaluate(({id,language})=>{
    sessionStorage.setItem('taxpay-taxpayer-preview-user',id);
    sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify({
      profileId:id,capability:'P'.repeat(43),language,
      selectedListId:null,paymentSessionId:'00000000-0000-4000-8000-000000000001'
    }));
  },{id,language});
  await page.goto('/?action=account_profile');
}

async function assertPreviewProfile(
  page: import('@playwright/test').Page,
  id: (typeof DEMO_USER_IDS)[number],
  language: 'en' | 'bn',
  expected: readonly string[],
) {
  await openPreviewProfile(page, id, language);
  const template = page.getByTestId('taxpayer-unified-profile-page');
  const profile = template.getByTestId('user1-taxpayer-profile');
  await expect(template.getByRole('heading', { name: language === 'bn' ? 'করদাতা প্রোফাইল' : 'Taxpayer profile' })).toBeVisible();
  await expect(profile).toBeVisible();
  await expect(profile.getByText((language === 'bn' ? 'অ্যাকাউন্ট: ' : 'Account: ') + id)).toBeVisible();
  await expect(profile.locator('[data-profile-field="taxpayerName"]')).toContainText(language === 'bn' ? DEMO_USERS[id].nameBn : DEMO_USERS[id].nameEn);
  const renderedFields = await profile.locator('[data-profile-field]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-profile-field')));
  expect(renderedFields, `exact same ordered 24 fields for ${id} (${language})`).toEqual(expected);
  expect(new Set(renderedFields).size).toBe(24);
  for (const card of ['profile-personal-card', 'profile-contact-card', 'profile-certificate-card']) {
    await expect(profile.getByTestId(card)).toBeVisible();
  }
  await expect(profile.getByTestId('profile-jurisdiction-card')).toHaveCount(0);
  expect(await profile.getByTestId('user1-profile-summary').locator('[data-profile-field]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-profile-field')))).toEqual(['tinType', 'taxesZone', 'taxesRange', 'taxesCircle', 'registeredOn', 'lastLoginAt']);
  expect(await profile.getByTestId('profile-contact-card').locator('[data-profile-field]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-profile-field')))).toEqual(['mobileNumber', 'emailAddress', 'registeredAddress', 'currentAddress', 'district', 'country']);
  const fixture = demoTaxpayerFixtureForTin(DEMO_USERS[id].tin);
  if (!fixture) throw new Error('Missing fictional profile fixture for ' + id);
  await expect(profile.locator('[data-profile-field="taxesCircle"]')).toContainText(fixture.jurisdiction.taxCircle);
  await expect(profile.locator('[data-profile-field="taxesZone"]')).toContainText(fixture.jurisdiction.taxZone);
  await expect(profile.locator('[data-profile-field="taxesRange"]')).toContainText(fixture.jurisdiction.taxRange);
  await expect(profile.locator('[data-profile-field="district"]')).toContainText(language === 'bn' ? 'জেলা' : 'District');
  await expect(profile.locator('[data-profile-field="country"]')).toContainText(language === 'bn' ? 'দেশ' : 'Country');
  await expect(profile).not.toContainText(/TIN Registration|Registration Card|টিআইএন নিবন্ধন|নিবন্ধন কার্ড/);
  if (id !== 'user1') {
    await expect(profile).not.toContainText(language === 'bn' ? DEMO_USERS.user1.nameBn : DEMO_USERS.user1.nameEn);
    await expect(profile.locator('[data-profile-field="tin"]')).toContainText(language === 'bn' ? 'পাওয়া যায়নি' : 'Not available');
    await expect(profile.getByRole('button', { name: language === 'bn' ? 'টিআইএন কপি করুন' : 'Copy TIN' })).toBeDisabled();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    `no horizontal overflow: ${id} (${language})`).toBeLessThanOrEqual(2);
}

for(const language of ['en','bn'] as const){
  test(`all 30 preview accounts use the exact same approved 24-field profile template in ${language.toUpperCase()} on desktop`,async({page},info)=>{
    test.skip(info.project.name!=='desktop-1280','Complete account parity matrix on desktop');
    test.setTimeout(240_000);
    const expected=TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER.map(([field])=>field);
    expect(expected.length).toBe(24);
    expect(new Set(expected).size).toBe(24);
    expect(expected).toContain('district');
    expect(expected).toContain('country');
    for(const id of DEMO_USER_IDS){
      await assertPreviewProfile(page,id,language,expected);
    }
    // Verify reachable navigation from account_notifications -> Profile retains the active preview owner.
    await page.goto('/?action=account_notifications');
    await page.locator('.taxpayer-reference-rail').waitFor({state:'attached'});
    const rail=page.getByRole('complementary',{name:/Taxpayer desktop navigation|করদাতা ডেস্কটপ নেভিগেশন/});
    if(await rail.isVisible()){
      await rail.getByRole('button',{name:/^(Profile|প্রোফাইল)$/}).click();
    }else{
      await page.getByTestId('unified-nav-profile').click();
    }
    await expect(page.getByTestId('taxpayer-unified-profile-page')).toBeVisible();
    await expect(page.getByRole('heading',{name:/^(Taxpayer profile|করদাতা প্রোফাইল)$/})).toBeVisible();
    expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe(DEMO_USER_IDS[DEMO_USER_IDS.length-1]);
  });
}

test('small screens cover all 30 accounts in Bengali and English without overflow',async({page},info)=>{
  test.skip(!['mobile-320','mobile-375'].includes(info.project.name),'320/375 mobile layouts');
  test.setTimeout(360_000);
  const expected=TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER.map(([field])=>field);
  for(const id of DEMO_USER_IDS){
    await assertPreviewProfile(page,id,'bn',expected);
  }
  for(const id of DEMO_USER_IDS){
    await assertPreviewProfile(page,id,'en',expected);
  }
});

test('mid-size mobile widths (390px and 430px) preserve the 24-field profile template across all 30 accounts in EN and BN',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Runs 390px and 430px mobile viewport checks once');
  test.setTimeout(360_000);
  const expected=TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER.map(([field])=>field);
  for(const width of [390,430] as const){
    await page.setViewportSize({width,height:844});
    for(const language of ['en','bn'] as const){
      for(const id of DEMO_USER_IDS){
        await assertPreviewProfile(page,id,language,expected);
      }
    }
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
  // Unauthenticated demoUser=user1 without a verified preview session cannot open full registration profile.
  await page.goto('/?action=account_profile&demoUser=user1');
  await expect(page.getByTestId('taxpayer-unified-profile-page')).toHaveCount(0);
  await expect(page.getByTestId('user1-taxpayer-profile')).toContainText('Taxpayer profile is not available for this account.');
});

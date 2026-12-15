import {setWorkspaceLanguage} from './workspace-language';
import { expect, test } from '@playwright/test';

test('public page does not claim real payment processing or grant account roles',async({page})=>{
 await page.goto('/?action=landing');
 await expect(page.locator('#public-home-title')).toBeVisible();
 await expect(page.getByText('No government payments or challans are issued here.')).toHaveCount(0);
 await expect(page.getByRole('combobox',{name:'Demo role'})).toHaveCount(0);
 await expect(page.locator('[data-benefit="payments"]')).toBeVisible();
 await expect(page.getByTestId('home2-root').getByRole('banner').getByRole('button',{name:'Log in'})).toBeVisible();
 await expect(page.locator('#public-faq')).toBeHidden();
 await setWorkspaceLanguage(page,'bn');
 await expect(page.locator('#public-home-title')).toBeVisible();
 await expect(page.locator('#public-faq')).toBeHidden();
 await expect(page.getByText('এখানে সরকারি পেমেন্ট বা চালান ইস্যু হয় না।')).toHaveCount(0);
});

test('legacy help URL resolves to maintained guide without an unverified tax calculator', async ({page}) => {
  await page.goto('/?action=guidance');
  await expect(page.getByRole('heading',{name:'Sohojkor user guide'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Proceed to Pay Estimated Tax'})).toHaveCount(0);
  await setWorkspaceLanguage(page,'bn');
  await expect(page.getByRole('heading',{name:'সহজকর ব্যবহার নির্দেশিকা'})).toBeVisible();
});

test('travel tax simulation cannot be presented as a real immigration challan',async ({page})=>{
  await page.goto('/?action=travel');
  await expect(page.getByRole('heading', {name:'Travel tax'})).toBeVisible();
  await expect(page.locator('#travel-passenger-tab-first-BD')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#travel-tax-route-results')).toHaveCount(0);
  await expect(page.getByText(/Calculated total/i).first()).toHaveCount(1);
  await expect(page.getByText(/government A-Challan issued/i)).toHaveCount(0);
});

test('public mobile shared navigation keeps public information, EN/BN, and accessible controls',async({page},info)=>{
 test.skip(info.project.name==='desktop-1280','Mobile navigation only');
 await page.goto('/?action=user_guide');
 const header=page.getByTestId('unified-top-nav');
 const home=header.getByTestId('home2-header-brand');
 await expect(home).toBeVisible();
 await home.focus();await expect(home).toBeFocused();
 const login=header.getByRole('button',{name:'Log in',exact:true});
 await expect(login).toBeVisible();
 const bounds=await login.boundingBox();
 expect(bounds).not.toBeNull();
 expect(bounds!.width).toBeGreaterThanOrEqual(43.5);
 expect(bounds!.height).toBeGreaterThanOrEqual(36);
 const dock=page.getByTestId('public-unified-bottom-nav');
 await expect(dock).toBeVisible();
 await expect(dock.getByRole('button',{name:'Home',exact:true})).toBeVisible();
 await expect(dock.getByRole('button',{name:'Guide',exact:true})).toBeVisible();
 await expect(dock.getByRole('button',{name:'Report',exact:true})).toBeVisible();
 await expect(dock.getByRole('button',{name:'Pay tax',exact:true})).toBeVisible();
 await setWorkspaceLanguage(page,'bn');
 await expect(dock.getByRole('button',{name:'হোম',exact:true})).toBeVisible();
 await expect(dock.getByRole('button',{name:'নির্দেশিকা',exact:true})).toBeVisible();
 await expect(dock.getByRole('button',{name:'রিপোর্ট',exact:true})).toBeVisible();
 await expect(dock.getByRole('button',{name:'কর পরিশোধ করুন',exact:true})).toBeVisible();
});
import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import { expect, test } from '@playwright/test';

test('the former Office login alias rejects safely to home-2 while Log in opens the Sohojkor taxpayer popup', async ({page}) => {
  await page.goto('/?action=office_login');
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.locator('#public-home-title')).toBeVisible();
  await expect(page.locator('.office-auth')).toHaveCount(0);
  await page.getByRole('banner').getByRole('button', { name: 'Log in', exact: true }).click();
  const dialog=page.getByRole('dialog',{name:'Login to your sohojkor account'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('TIN',{exact:true})).toBeVisible();
  await expect(dialog.getByLabel('Password',{exact:true})).toHaveAttribute('type','password');
  await expect(page.locator('.office-auth')).toHaveCount(0);
  await dialog.getByRole('button',{name:'Close'}).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
});

test('login popup preserves Bengali interface and returns to taxpayer dashboard', async ({page}) => {
  await page.goto('/?action=taxpayer_login&lang=bn');
  const dialog=page.getByRole('dialog',{name:/অ্যাকাউন্টে লগইন করুন/});
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('টিআইএন',{exact:true}).fill(testLoginTin('user4'));
  await dialog.getByLabel('পাসওয়ার্ড',{exact:true}).fill('user4');
  await dialog.getByRole('button',{name:'লগইন'}).click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  await expect(page).toHaveURL(/lang=bn/);
  await expect(page.getByRole('heading',{name:'আপনার করের সারসংক্ষেপ'})).toBeVisible();
});

import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import { expect, test, type Page } from '@playwright/test';

async function verifyProgress(page: Page, bn: boolean) {
  await page.goto('/?action=taxpayer_login');
  const login = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await login.getByLabel('TIN',{exact:true}).fill(testLoginTin('user2'));
  await login.getByLabel('Password', { exact: true }).fill('user2');
  await login.getByRole('button', { name: 'Login' }).click();
  await expect(login).toHaveCount(0);
  // Approved route contract retired legacy ?action=wizard; signed-in PaymentActivityWizard lives on ?action=history.
  await page.goto('/?action=history' + (bn ? '&lang=bn' : ''));
  const payment = page.getByRole('region', { name: bn ? 'নতুন পেমেন্ট' : 'New payment' });
  const progress = payment.getByRole('list', { name: bn ? 'পেমেন্টের ধাপ' : 'Payment steps' });
  await expect(progress.locator('li')).toHaveCount(4);
  await expect(progress.locator('li[data-progress-status="current"]')).toHaveCount(1);
  await expect(progress.locator('li').nth(2)).toContainText(bn ? 'পেমেন্ট ও পর্যালোচনা' : 'Payment and review');

  await payment.locator('[data-payment-service="TAX_WITH_RETURN"]').click();
  await expect(progress.locator('li[data-progress-status="complete"]')).toHaveCount(1);
  await expect(progress.locator('li[data-progress-status="current"]')).toHaveCount(1);
  await expect(progress.locator('li[data-progress-status="upcoming"]')).toHaveCount(2);

  await payment.getByRole('button', { name: bn ? /পেমেন্ট করুন/ : /Make payment/ }).click();
  await expect(progress.locator('li[data-progress-status="complete"]')).toHaveCount(2);
  await expect(progress.locator('li[data-progress-status="current"]')).toHaveCount(1);
  await expect(progress.locator('li[data-progress-status="upcoming"]')).toHaveCount(1);
  await expect(progress.locator('li[data-progress-status="current"]')).toContainText(bn ? 'পেমেন্ট ও পর্যালোচনা' : 'Payment and review');
}

test('payment activity progress tracks one current stage in English', async ({ page }) => {
  await verifyProgress(page, false);
});

test('payment activity progress tracks one current stage in Bengali', async ({ page }) => {
  await verifyProgress(page, true);
});

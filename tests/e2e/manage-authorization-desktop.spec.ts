import {testLoginTin} from '../testLoginTin';
import { expect, test, type Page } from '@playwright/test';
import {blockDisconnectedFunctions} from './disconnected-demo-fixtures';

async function signIn(page: Page, userId: 'user1' | 'user2') {
  await page.goto('/?action=taxpayer_login');
  const login = page.getByRole('dialog', { name: 'Log In to your Shohojkor Account' });
  await login.getByLabel('TIN',{exact:true}).fill(testLoginTin(userId));
  await login.getByLabel('Password',{exact:true}).fill(userId);
  await login.getByRole('button', { name: 'Login' }).click();
  // The preview backend is mocked in this browser test. Supply the corresponding
  // fictional session in storage; the separate local Edge/SQL acceptance test
  // proves that forged/mismatched capabilities are rejected in the real API.
  await page.evaluate((actor) => {
    sessionStorage.setItem('taxpay-taxpayer-preview-user', actor);
    sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify({
      profileId:actor,capability:(actor==='user1'?'A':'B').repeat(43),
      paymentSessionId:'00000000-0000-4000-8000-000000000001',
      language:'en',selectedListId:null
    }));
  },userId);
  await page.goto('/?action=manage_authorization');
}

test('removed manage_authorization route redirects safely without rendering legacy authorization UI', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const disconnected = process.env.VITE_SUPABASE_DISABLED === 'true';
  const noRemote = disconnected ? await blockDisconnectedFunctions(page) : () => 0;
  await signIn(page, 'user1');
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page.getByTestId('manage-authorization')).toHaveCount(0);
  expect(noRemote()).toBe(0);
});

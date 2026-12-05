import {expect, type Page} from '@playwright/test';

/** Exercise the canonical Home2 route (via legacy alias normalization) before
 * entering the shared public information shell. */
export async function openPublicInformationFromDefaultHome(page: Page, lang: 'en' | 'bn' = 'en') {
  await page.goto('/?action=landing&lang=' + lang);
  await expect(page).toHaveURL(new RegExp(`[?&]action=home-2(?:&|$)`));
  const home = page.getByTestId('home2-root');
  await expect(home).toBeVisible();
  await expect(home.getByTestId('home2-sohojkor-logo')).toBeVisible();
  await expect(home.getByRole('banner').getByRole('navigation')).toHaveCount(0);
  await home.getByTestId('home2-card-guide-action').click();
  await expect(page).toHaveURL(/action=user_guide/);
  // The router changes URL before the lazy guide screen has mounted.
  await expect(page.getByRole('heading', {name: lang === 'bn' ? 'সহজকর ব্যবহার নির্দেশিকা' : 'Sohojkor user guide'})).toBeVisible();
}

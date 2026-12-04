import { expect, type Page } from '@playwright/test';

/** Travel Tax is available through the fixed Other Tax action on the hero.
 * Its route is independent of whichever illustration is currently visible. */
export async function openTravelTaxFromBanner(page: Page) {
  const home2Other = page.getByTestId('home2-other');
  if (await home2Other.isVisible().catch(() => false)) {
    await home2Other.click();
  } else {
    const carousel = page.getByRole('region', { name: /Tax payment service banners|কর পরিশোধের সেবা ব্যানার/ }).or(page.locator('.public-hero-carousel')).first();
    await expect(carousel).toBeVisible();
    await carousel.getByRole('button', { name: /^(?:Other Tax|অন্যান্য কর)$/ }).click();
  }
  const access = page.locator('.taxpay-modal[data-public-service="login"]');
  await expect(access).toBeVisible();
  const signedInContinue = access.getByRole('button', { name: /^(?:Continue with your account|আপনার অ্যাকাউন্ট দিয়ে এগিয়ে যান)$/i });
  if (await signedInContinue.isVisible()) await signedInContinue.click();
  else await access.getByRole('button', { name: /^(?:Walk-in Payment|ওয়াক-ইন পেমেন্ট)$/i }).click();
  await page.getByTestId('other-tax-chooser').getByRole('button', { name: /^(?:Travel Tax|ভ্রমণ কর)/i }).click();
}

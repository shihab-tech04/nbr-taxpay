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
  const chooser = page.getByTestId('other-tax-chooser');
  const access = page.locator('.taxpay-modal[data-public-service="login"]');
  await expect(chooser.or(access).first()).toBeVisible();
  if (await access.isVisible().catch(() => false)) {
    await access.getByRole('button', { name: /^(?:Walk-in Payment|ওয়াক-ইন পেমেন্ট)$/i }).click();
  }
  await expect(chooser).toBeVisible();
  await chooser.getByRole('button', { name: /^(?:Travel Tax|ভ্রমণ কর)/i }).click();
}

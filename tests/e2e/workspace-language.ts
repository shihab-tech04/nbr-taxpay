import { expect, type Page } from '@playwright/test';

/**
 * Use the actually visible language control at each viewport.
 * The mobile utility lives in the two-section Services menu, not the header.
 * Preserve responsive behavior, keyboard-accessible dialog controls, and
 * the existing tests' legal, ownership and persistence assertions.
 */
export async function setWorkspaceLanguage(page: Page, language: 'en' | 'bn') {
  const home2 = page.getByTestId('home2-root');
  const mobile = (page.viewportSize()?.width ?? 1280) <= 900;
  // A guide topic focuses and scrolls its article into view. Restore the top
  // navigation before waiting on a visible header; waiting first can deadlock.
  if(mobile) await page.evaluate(() => window.scrollTo(0, 0));
  // Hidden desktop/mobile shells stay mounted on some routes. Restrict the wait to
  // a visible candidate so the first hidden shell cannot block the real control.
  await page.locator('[data-testid="home2-root"]:visible, .public-home-header:visible, .citizen-header:visible, .citizen-corners:visible, .taxpayer-reference-rail:visible').first().waitFor({ state: 'visible' });
  if (await home2.isVisible()) {
    if (await home2.getAttribute('lang') !== language) {
      const bannerToggle = home2.getByRole('banner').getByRole('button', { name: language === 'bn' ? 'Switch to Bangla' : 'Switch to English' });
      if (await bannerToggle.isVisible().catch(() => false)) {
        await bannerToggle.click();
      } else {
        // Unified public navbar retired the top-nav language toggle (systemAuditContracts.test.ts).
        // Dispatching popstate updates TaxProvider language in-place without resetting carousel state.
        await page.evaluate((nextLang) => {
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('lang', nextLang);
          window.history.pushState(window.history.state, '', nextUrl.toString());
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, language);
      }
    }
    await expect(home2).toHaveAttribute('lang', language);
    return;
  }
  if (!mobile) {
    // The public desktop header remains frozen; private desktop uses CitizenNavigation.
    if (await page.locator('.public-home-header').isVisible()) {
      await page.locator('.public-home-header').getByRole('button', {
        name: language === 'bn' ? 'বাংলা' : 'Switch to English', exact: true,
      }).click();
      return;
    }
    // The approved taxpayer sidebar is also used at intermediate desktop widths.
    // Detect the visible control rather than assuming a header from viewport width.
    const rail = page.locator('.taxpayer-reference-rail');
    if (await rail.isVisible()) {
      await rail.getByRole('button', { name: language === 'bn' ? 'বাংলা' : 'English' }).click();
      return;
    }
    await page.locator('.citizen-header').getByRole('button', {
      name: language === 'bn' ? 'বাংলা' : 'EN', exact: true,
    }).click();
    return;
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.citizen-header')).not.toHaveClass(/citizen-header--hidden/);
  const dockMore = page.locator('[data-mobile-dock-more="true"]');
  if (await dockMore.isVisible().catch(() => false)) {
    await dockMore.click();
  } else {
    await page.locator('.citizen-mobile-menu-trigger').click();
  }
  const before = page.getByRole('dialog', { name: language === 'bn' ? 'Services & menu' : 'সেবা ও মেনু' });
  await before.getByRole('button', { name: language === 'bn' ? 'বাংলা' : 'English', exact: true }).click();
  const after = page.getByRole('dialog', { name: language === 'bn' ? 'সেবা ও মেনু' : 'Services & menu' });
  await after.getByRole('button', { name: language === 'bn' ? 'বন্ধ করুন' : 'Close' }).click();
  await expect(after).toHaveCount(0);
}

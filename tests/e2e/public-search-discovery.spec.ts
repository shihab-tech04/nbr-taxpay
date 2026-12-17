import { setWorkspaceLanguage } from './workspace-language';
import { expect, test } from '@playwright/test';

test('search uses the established heading and concise help on Home 2', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?action=landing');
  const headingWrap = page.getByTestId('home2-record-heading');
  const heading = headingWrap.getByRole('heading', { name: 'Find a payment record' });
  const description = headingWrap.getByText('Search by challan, token or transaction reference.');
  await expect(heading).toBeVisible();
  await expect(description).toHaveAttribute('id', 'home2-desktop-search-desc');
  await expect(headingWrap.locator('svg')).toHaveCount(1);
  await expect(headingWrap.locator('[aria-hidden="true"] svg, svg[aria-hidden="true"]')).toHaveCount(1);
  await expect(heading.locator('svg')).toHaveCount(0);
  await expect(headingWrap.getByText(/For guest-payment records/)).toHaveCount(0);
  const search = page.getByTestId('home2-reference');
  await expect(search).toBeVisible();
  await expect(search).toHaveAttribute('aria-describedby', /home2-desktop-search-desc/);
  await expect(search).toHaveAttribute('placeholder', 'Challan, token or reference');
});

test('typing into Home 2 search keeps card height stable and enables record search', async ({ page }) => {
  await page.goto('/?action=landing');
  await page.evaluate(async () => { await document.fonts.ready; });
  const headingWrap = page.getByTestId('home2-record-heading');
  const card = headingWrap.locator('..');
  const search = page.getByTestId('home2-reference');
  const cardHeightBefore = await card.evaluate(element => element.getBoundingClientRect().height);
  await search.fill('DEMO-REF-001');
  const cardHeightAfter = await card.evaluate(element => element.getBoundingClientRect().height);
  expect(Math.abs(cardHeightAfter - cardHeightBefore)).toBeLessThan(2);
  await expect(card.getByRole('button', { name: 'Clear search' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
});

test('keyboard can submit a synthetic reference without leaking it into URL', async ({ page }) => {
  await page.goto('/?action=landing');
  const search = page.getByTestId('home2-reference');
  await search.fill('TKN-882190');
  await search.press('Enter');
  await expect(page).toHaveURL(/action=verify/);
  expect(page.url()).not.toContain('TKN-882190');
  const dialog = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.receipt-view--embedded')).toContainText('TKN-882190');
});

test('matching reference opens the receipt modal without exposing the reference in the URL', async ({ page }) => {
  await page.goto('/?action=landing');
  const search = page.getByTestId('home2-reference');
  await search.fill('AC-2025-06-DEMO-REF-003');
  await search.press('Enter');
  await expect(page).toHaveURL(/action=verify/);
  expect(page.url()).not.toContain('DEMO-REF');
  const modal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await expect(modal.locator('.receipt-view--embedded')).toContainText('AC-2025-06-DEMO-REF-003');
  await expect(modal.getByRole('button', { name: 'Back to search' })).toHaveCount(0);
  await modal.getByRole('button', { name: 'Close modal' }).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page.getByTestId('home2-reference')).toBeVisible();
});

test('search input clears and translates cleanly into Bangla', async ({ page }) => {
  await page.goto('/?action=landing');
  const search = page.getByTestId('home2-reference');
  await search.fill('DEMO');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');
  await setWorkspaceLanguage(page, 'bn');
  await expect(page.getByTestId('home2-record-heading').getByRole('heading', { name: 'পেমেন্ট রেকর্ড খুঁজুন' })).toBeVisible();
  await expect(page.getByTestId('home2-reference')).toHaveAttribute('placeholder', 'চালান, টোকেন বা রেফারেন্স');
});

test('search card preserves height and never overflows narrow or wide screens', async ({ page }) => {
  for (const width of [320, 375, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('/?action=landing');
    const card = page.getByTestId('home2-record-heading').locator('..');
    const heightBefore = await card.evaluate(element => element.getBoundingClientRect().height);
    await page.getByTestId('home2-reference').fill('DEMO');
    const geometry = await page.evaluate(() => {
      const section = document.querySelector<HTMLElement>('[data-testid="home2-record-heading"]')!.parentElement!;
      const bounds = section.getBoundingClientRect();
      return {
        left: bounds.left,
        right: bounds.right,
        viewportWidth: innerWidth,
        pageWidth: document.documentElement.scrollWidth,
        cardHeight: bounds.height,
      };
    });
    expect(geometry.left).toBeGreaterThanOrEqual(0);
    expect(geometry.right).toBeLessThanOrEqual(geometry.viewportWidth + 1);
    expect(geometry.pageWidth).toBeLessThanOrEqual(geometry.viewportWidth + 1);
    expect(Math.abs(geometry.cardHeight - heightBefore)).toBeLessThan(2);
  }
});

test('receipt modal examples are keyboard-accessible, private-reference safe and do not resize the search card', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/?action=landing');
  const card = page.getByTestId('home2-record-heading').locator('..');
  const search = page.getByTestId('home2-reference');
  const before = await card.evaluate(element => element.getBoundingClientRect().height);
  await search.focus();
  expect(Math.abs((await card.evaluate(element => element.getBoundingClientRect().height)) - before)).toBeLessThan(2);
  await search.fill('UNMATCHED-SAMPLE-QUERY');
  await search.press('Enter');
  await expect(page).toHaveURL(/action=verify/);
  expect(page.url()).not.toContain('UNMATCHED-SAMPLE-QUERY');
  const modal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await expect(modal.locator('.receipt-lookup__sample')).toHaveCount(3);
});

test('receipt lookup modal displays sample numbers without underline decoration', async ({ page }) => {
  await page.goto('/?action=landing');
  const search = page.getByTestId('home2-reference');
  await search.fill('UNMATCHED-SAMPLE-QUERY');
  await search.press('Enter');
  const modal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  const samples = modal.locator('.receipt-lookup__sample');
  await expect(samples).toHaveCount(3);
  await expect(samples.first()).toHaveCSS('text-decoration-line', 'none');
});

test('public search submission opens receipt dialog without exposing initialReference in URL', async ({ page }) => {
  await page.goto('/?action=landing&lang=en');
  const search = page.getByTestId('home2-reference');
  await search.fill('TKN-882190');
  await search.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Payment status & receipt' })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('initialReference')).toBeNull();
});

test('unmatched public examples never falsely imply that actual payment SQL was searched (EN/BN)', async ({ page }) => {
  for (const language of ['en', 'bn'] as const) {
    await page.goto('/?action=landing&lang=' + language);
    const search = page.getByTestId('home2-reference');
    await search.fill('ZZ-UNKNOWN-REFERENCE-765');
    await search.press('Enter');
    await expect(page).toHaveURL(/action=verify/);
    await expect(page.getByTestId('receipt-mobile-required')).toBeVisible();
  }
});

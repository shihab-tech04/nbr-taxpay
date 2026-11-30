import { expect, test } from '@playwright/test';

for (const lang of ['en', 'bn']) {
  test('WS01 default public homepage, CMS header and preserved links: '+lang, async ({page}) => {
    await page.goto('/?lang='+lang);
    const root = page.getByTestId('home2-root');
    await expect(root).toBeVisible();
    const header = root.getByRole('banner');
    await expect(header.getByTestId('home2-header-brand').getByRole('img')).toBeVisible();
    await expect(header.getByRole('navigation')).toHaveCount(0);
    await expect(header.getByRole('button')).toHaveCount(2);
    await expect(root.getByTestId('home2-reference')).toBeVisible();
    await expect(root.getByTestId('home2-guide-action')).toBeVisible();
    expect(await header.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    await page.goto('/?action=landing&lang='+lang);
    await expect(page.getByTestId('home2-root')).toHaveCount(0);
    await expect(page.locator('.public-benefits__item')).toHaveCount(6);
    await page.goto('/?action=home-3&lang='+lang);
    await expect(page.getByTestId('home2-root')).toHaveCount(0);
    await page.goto('/?action=home-2&lang='+lang);
    await expect(root).toBeVisible();
    await page.screenshot({path: 'test-results/screenshots/ws01-header-'+lang+'-'+(page.viewportSize()?.width??0)+'.png', animations:'disabled'});
  });
}

import {expect,test} from '@playwright/test';
import {mockPublishedBannerCms} from './mock-published-banners';

test.beforeEach(async ({page}) => { await mockPublishedBannerCms(page); });

/** Public synthetic user1 preview exercises real source-backed components.
 * The separate signed-in EN/BN contract tests authenticate the account.
 * No payment, SQL or third-party data is mutated by these tests.
 */
test('real Activity register bounds each recipient summary and preserves Details on desktop and phone',async ({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','One browser checks both locales and phone geometry');
  test.setTimeout(120000);
  for(const lang of ['en','bn']){
    await page.setViewportSize({width:1280,height:900});
    await page.goto('/?action=history&demoUser=user1&scenarioYear=2025-2026&lang='+lang);
    const table=page.getByTestId('taxpayer-transaction-table');
    await expect(table).toBeVisible();
    await expect(table.locator('thead th')).toHaveCount(6);
    const recipients=table.locator('tbody [data-column-key="paid-for"]');
    expect(await recipients.count()).toBeGreaterThan(0);
    for(const cell of await recipients.all())expect(await cell.getByTestId('transaction-party-primary').count()).toBeLessThanOrEqual(1);
    const row=table.locator('tbody tr').first();
    await expect(row.locator('button')).toHaveCount(0);
    await row.click();
    await expect(page.getByRole('dialog').last()).toBeVisible();
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:375,height:812});
    await page.goto('/?action=history&demoUser=user1&scenarioYear=2025-2026&lang='+lang);
    const mobile=page.getByTestId('taxpayer-transaction-mobile-cards');
    await expect(mobile).toBeVisible();
    const cards=mobile.locator(':scope > li');
    expect(await cards.count()).toBeGreaterThan(0);
    for(const card of await cards.all()){
      await expect(card.locator('dt')).toHaveCount(6);
      await expect(card.locator('button')).toHaveCount(0);
      expect(await card.getByTestId('transaction-party-primary').count()).toBeLessThanOrEqual(2);
    }
    await cards.first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),
      'No full-page horizontal overflow on the phone').toBeLessThanOrEqual(2);
  }
});


test('desktop table retains six fields and keeps all fields reachable by local scrolling',async ({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Measured at real laptop widths with EN/BN');
  for(const lang of ['en','bn'] as const){
    await page.setViewportSize({width:1024,height:820});
    await page.goto('/?action=history&demoUser=user1&scenarioYear=2025-2026&lang='+lang);
    const table=page.getByTestId('taxpayer-transaction-table');
    const viewport=page.locator('.taxpayer-transaction-panel .taxpay-table-viewport');
    await expect(viewport).toBeVisible();
    await expect(table.locator('thead th')).toHaveCount(6);
    await expect(viewport).toHaveAttribute('tabindex','0');
    const geometry=await table.evaluate(t=>({table:t.getBoundingClientRect().width,viewport:t.parentElement!.clientWidth}));
    expect(geometry.table).toBeLessThanOrEqual(1300);
    expect(geometry.table).toBeGreaterThanOrEqual(geometry.viewport-2);
    const row=table.locator('tbody tr').first();
    await expect(row.getByTestId('transaction-reference')).not.toHaveText('');
    await expect(row.locator('button')).toHaveCount(0);
    for(const key of ['payment','date','paid-by','paid-for','status','amount']){
      const cell=row.locator('[data-column-key="'+key+'"]');
      await cell.scrollIntoViewIfNeeded();
      const [pane,box]=await Promise.all([viewport.boundingBox(),cell.boundingBox()]);
      expect(pane&&box&&box.x>=pane.x-2&&box.x+box.width<=pane.x+pane.width+2).toBeTruthy();
    }
    await row.focus();await row.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');await expect(row).toBeFocused();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
});

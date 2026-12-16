import type {Page} from '@playwright/test';

/** Opens Travel Tax through the taxpayer's existing Pay Tax menu on desktop/mobile. */
export async function openTaxpayerTravelTax(page:Page):Promise<void>{
  const rail=page.locator('.taxpayer-reference-rail');
  // The desktop rail is mounted on both breakpoints; wait for the shell, then
  // select the actually visible navigation. Hidden is not the same as unloaded.
  await rail.waitFor({state:'attached'});
  if(await rail.isVisible()){
    await rail.getByRole('button',{name:'Pay tax menu'}).click();
    await rail.getByRole('menuitem',{name:'Travel tax',exact:true}).click();
  }else{
    const dockMore = page.locator('[data-mobile-dock-more="true"]');
    if (await dockMore.isVisible()) {
      await dockMore.click();
    } else {
      const compactMenu = page.locator('.citizen-corner--top-left');
      if (await compactMenu.isVisible()) {
        await compactMenu.click();
      } else {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.locator('[data-mobile-dock-more="true"]').click();
      }
    }
    await page.locator('#citizen-menu-dialog').getByRole('button', { name: 'Travel tax', exact: true }).click();
  }
}

/** Uses the existing two-choice payment workflow from the taxpayer rail or floating Pay action. */
export async function openTaxpayerPayTax(page:Page):Promise<void>{
  const rail=page.locator('.taxpayer-reference-rail');
  // The desktop rail is mounted on both breakpoints; wait for the shell, then
  // select the actually visible navigation. Hidden is not the same as unloaded.
  await rail.waitFor({state:'attached'});
  if(await rail.isVisible()){
    await rail.getByRole('button',{name:'Pay Tax menu'}).click();
    await rail.getByRole('menuitem',{name:'Pay income tax',exact:true}).click();
  }else{
    await page.getByRole('button',{name:'Pay — select payment type'}).click();
    await page.getByRole('menuitem',{name:'Pay income tax',exact:true}).click();
  }
}

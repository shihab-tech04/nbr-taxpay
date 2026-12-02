import { expect, test, type Locator } from '@playwright/test';

async function assertViewportFit(modal: Locator) {
  await expect.poll(async()=>modal.evaluate(el=>{
    const r=el.getBoundingClientRect();
    const body=el.querySelector('.taxpay-modal__body')!;
    const footer=el.querySelector('.taxpay-modal__footer');
    const f=footer?.getBoundingClientRect();
    const b=body.getBoundingClientRect();
    return Math.max(0,-r.top,-r.left,r.right-innerWidth,r.bottom-innerHeight,
      body.scrollWidth-body.clientWidth,
      footer && getComputedStyle(footer).display!=='none' && f ? b.bottom-f.top : 0);
  }),{message:'Modal stays within viewport with no horizontal overflow or footer overlap'}).toBeLessThanOrEqual(2);
}

async function assertCompactContent(modal:Locator, content:Locator, maxGap:number) {
  await assertViewportFit(modal);
  await expect.poll(async()=>{
    const [b,c]=await Promise.all([modal.locator('.taxpay-modal__body').boundingBox(),content.boundingBox()]);
    if(!b||!c)return Infinity;
    return Math.max(0,b.y+b.height-c.y-c.height);
  },{message:'No unused fixed-height region after the last content panel'}).toBeLessThanOrEqual(maxGap);
}
import { openTravelTaxFromBanner } from './public-travel-tax-entry';
import { fillTravelDetails } from './travel-tax-test-helper';

async function reachTravelPreview(page: import('@playwright/test').Page, multiple = false) {
  await page.goto('/?action=landing');
  await openTravelTaxFromBanner(page);
  const modal = page.getByRole('dialog', { name: 'Travel tax' });
  await modal.locator('#travel-passport-first').fill('TEST123456');
  await modal.locator('#travel-lookup-first').click();
  await modal.getByRole('button', { name: 'Add passenger', exact: true }).click();
  if (multiple) {
    await modal.locator('.travel-passenger-workspace__blank').getByRole('button', {name:'Bangladeshi', exact:true}).click();
    const second = modal.locator('.travel-passenger-workspace__entry');
    await second.locator('input[role="combobox"]').fill('TEST230001');
    await second.getByRole('button', {name:'Check Passport'}).click();
    await modal.getByRole('button', {name:'Add passenger', exact:true}).click();
  }
  await modal.getByRole('button', { name: 'Continue to travel details' }).click();
  await fillTravelDetails(modal);
  await assertViewportFit(modal);
  if ((page.viewportSize()?.width ?? 0) > 800) {
    await expect.poll(async()=>{
      const [body,edit,age]=await Promise.all([
        modal.locator('.taxpay-modal__body').boundingBox(),
        modal.locator('.travel-flow__edit-travel').boundingBox(),
        modal.locator('.travel-flow__age-breakdown').boundingBox()
      ]);
      if(!body||!edit||!age)return Infinity;
      return Math.max(0,body.y+body.height-Math.max(edit.y+edit.height,age.y+age.height));
    },{message:'Travel Details ends at the taller of its populated columns'}).toBeLessThanOrEqual(48);
    const rail = modal.locator('.travel-flow__summary');
    const list = rail.locator('.travel-flow__age-breakdown');
    await expect(list).toBeVisible();
    const geometry = await rail.evaluate(el => ({
      railWidth: el.clientWidth,
      bodyWidth: el.closest('.taxpay-modal__body')!.clientWidth,
      overflow: getComputedStyle(el).overflowY,
      listOverflow: getComputedStyle(el.querySelector('.travel-flow__age-breakdown')!).overflowY,
    }));
    expect(geometry.railWidth).toBeGreaterThan(geometry.bodyWidth * 0.35);
    expect(geometry.overflow).toBe('auto');
    expect(geometry.listOverflow).toBe('visible');
    if (multiple) {
      await expect(list.locator('.travel-flow__age-row')).toHaveCount(2);
      const visible = await list.evaluate(el => {
        const rail = el.closest('.travel-flow__summary')!.getBoundingClientRect();
        return Array.from(el.querySelectorAll('.travel-flow__age-row')).every(row => {
          const box = row.getBoundingClientRect(); return box.top >= rail.top && box.bottom <= rail.bottom + 2;
        });
      });
      expect(visible, 'Two passengers must fit without a nested scrollbar at standard desktop size').toBe(true);
    }
  }
  await modal.getByRole('button', { name: 'Continue to review' }).click();
  return modal;
}

test('Travel Tax keeps taxpayer v5 review and checkout components without a squeezed payment rail', async ({ page }) => {
  const modal = await reachTravelPreview(page, true);
  const preview = modal.getByTestId('travel-unified-final-preview');
  await expect(preview).toBeVisible();
  await expect(preview).toHaveClass(/payment-review--unified-v5/);
  await expect(preview.locator('.unified-v3-review')).toBeVisible();
  const passengerRows=preview.locator('.unified-v3-review__table tbody tr');
  await expect(passengerRows).toHaveCount(2);
  if ((page.viewportSize()?.width ?? 1280) <= 520) {
    for(const row of await passengerRows.all()){
      const metrics=await row.evaluate(el=>{
        const cells=Array.from(el.querySelectorAll('td'));
        return {height:el.getBoundingClientRect().height,labels:cells.slice(1).map(td=>getComputedStyle(td,'::before').content),
          heights:cells.map(td=>td.getBoundingClientRect().height),overflow:el.scrollWidth-el.clientWidth};
      });
      expect(metrics.height,'Compact passenger row must not inherit three 76px desktop cell heights').toBeLessThanOrEqual(165);
      expect(Math.max(...metrics.heights)).toBeLessThan(76);
      expect(metrics.labels).toEqual(['"Passport"','"Age"','"Tax"']);
      expect(metrics.overflow).toBeLessThanOrEqual(2);
    }
  }
  await expect(preview.getByTestId('travel-preview-total')).toContainText('2,000');
  await expect(preview.getByTestId('travel-preview-total-in-words')).toContainText('Two Thousand');
  await expect(preview.locator('.unified-v3-review__table tfoot')).toHaveCount(0);
  await expect(modal.locator('.travel-flow__summary')).toBeHidden();
  await expect(modal.getByTestId('travel-preview-receipt-contact')).toBeVisible();
  await expect(preview.getByTestId('travel-payment-details')).toBeVisible();
  const context = preview.locator('.travel-flow__review--unified');
  await expect(context.locator('div').filter({hasText:'Tax Zone'})).toContainText('Not available');
  await expect(context.locator('div').filter({hasText:'Tax Circle'})).toContainText('Not available');
  await expect(context.locator('div').filter({hasText:'Assessment Year'})).toContainText('2026-27');
  await expect(modal.getByRole('heading', {name:'Payer Details'})).toBeVisible();
  await modal.screenshot({path: test.info().outputPath('travel-final-preview.png'),animations:'disabled'});
  const metrics = await preview.evaluate(element => {
    const modalBody = element.closest('.taxpay-modal__body') as HTMLElement;
    return {
      overflow: modalBody.scrollWidth - modalBody.clientWidth,
      width: element.getBoundingClientRect().width,
      modalWidth: modalBody.getBoundingClientRect().width,
    };
  });
  expect(metrics.overflow).toBeLessThanOrEqual(2);
  expect(metrics.width).toBeGreaterThan(metrics.modalWidth * 0.8);
  await modal.locator('#travel-mobile').fill('01712345678');
  await modal.getByRole('button', { name: 'Make Payment', exact: true }).click();
  const checkout = modal.getByTestId('travel-payment-channel-screen');
  await expect(checkout).toBeVisible();
  await expect(checkout).toHaveClass(/payment-review--unified-v5/);
  await expect(checkout).toHaveClass(/unified-v5-payment-channel/);
  await expect(checkout.locator('.payment-review__channels')).toBeVisible();
  await expect(checkout.locator('.unified-v5-review-total')).toHaveCount(0);
  await expect(modal.getByTestId('mobile-payment-calculation')).toHaveCount(0);
  const bounds = await checkout.evaluate(el => {
    const dialog = el.closest('.taxpay-modal')!;
    const header = dialog.querySelector('.taxpay-modal__header')!.getBoundingClientRect();
    const body = dialog.querySelector('.taxpay-modal__body')!.getBoundingClientRect();
    const footer = dialog.querySelector('.taxpay-modal__footer')!.getBoundingClientRect();
    return {top:body.top-header.bottom,bottom:footer.top-body.bottom,height:body.height};
  });
  expect(bounds.top).toBeGreaterThanOrEqual(-1);
  expect(bounds.bottom).toBeGreaterThanOrEqual(-1);
  expect(bounds.height).toBeGreaterThan(150);
  await expect(checkout.locator('.payment-review__method-groups')).toHaveCount(0);
  await assertCompactContent(modal,checkout.locator('.payment-review__panel'),36);
  await modal.getByRole('button', { name: 'Pay online' }).click();
  await expect(checkout.locator('.payment-review__method-groups')).toBeVisible();
  await assertCompactContent(modal,checkout.locator('.payment-review__panel'),36);
  await modal.screenshot({path:test.info().outputPath('travel-payment-channel.png'),animations:'disabled'});
  await modal.getByRole('button', { name: 'Mobile banking' }).click();
  await expect(modal.locator('.travel-flow__summary')).toBeHidden();
  await modal.getByRole('button', { name: 'Back', exact: true }).first().click();
  await expect(modal.getByTestId('travel-unified-final-preview')).toBeVisible();
  await expect(modal.locator('#travel-mobile')).toHaveValue('01712345678');
});

test('Travel Tax sample result uses the shared compact walk-in receipt and account actions', async ({ page }, info) => {
  test.skip(!['desktop-1280', 'mobile-375', 'mobile-320'].includes(info.project.name), 'Full simulated result checked on desktop and both narrow layouts');
  const modal = await reachTravelPreview(page);
  await modal.locator('#travel-mobile').fill('01712345678');
  await modal.getByRole('button', { name: 'Make Payment', exact: true }).click();
  await modal.getByRole('button', { name: 'Pay online' }).click();
  await modal.getByRole('button', { name: 'Mobile banking' }).click();
  await modal.getByRole('radio', { name: 'Nagad' }).check();
  await modal.getByLabel(/I confirm the travel information/).check();
  await modal.getByRole('button', { name: 'Confirm sample payment' }).click();
  const result = modal.getByTestId('travel-payment-result');
  await expect(result).toBeVisible({ timeout: 12000 });
  await expect(result.getByRole('heading', { name: 'Payment record saved' })).toBeVisible();
  await expect(result.locator('.payment-lifecycle__overview')).toContainText('1,000');
  await expect(result.getByTestId('walkin-result-benefits')).toBeVisible();
  await assertCompactContent(modal,result.locator('.payment-lifecycle'),36);
  const widths=await result.evaluate(el=>{
    const body=el.closest('.taxpay-modal__body')!;
    const layout=el.querySelector('.payment-flow-embedded__confirmation-layout')!;
    const card=layout.querySelector('.payment-lifecycle')!;
    const style=getComputedStyle(layout);
    return {body:body.clientWidth,root:el.getBoundingClientRect().width,card:card.getBoundingClientRect().width,
      inset:parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)};
  });
  expect(Math.abs(widths.body-widths.root)).toBeLessThanOrEqual(2);
  expect(Math.abs(widths.body-widths.card-widths.inset)).toBeLessThanOrEqual(2);
  await expect(modal.locator('.taxpay-modal__footer')).toBeHidden();
  await expect(result.locator('.walkin-result-benefits__actions button')).toHaveCount(2);
  await expect(modal.getByTestId('payment-certificate-document')).toHaveCount(0);
  await modal.screenshot({path:info.outputPath('travel-payment-result.png'),animations:'disabled'});
  await result.getByTestId('walkin-challan-action').getByRole('button').first().click();
  await expect(modal.getByTestId('payment-certificate-document')).toBeVisible({ timeout: 12000 });
  await expect(modal.locator('.payment-flow-embedded--receipt')).toBeVisible();
  await expect(modal.locator('.receipt-view--walkin')).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Download' })).toBeVisible();
  await expect(modal.getByRole('button', { name:'Print certificate' })).toBeVisible();
  await modal.screenshot({path:info.outputPath('travel-challan-details.png'),animations:'disabled'});
  await expect(modal.getByTestId('payment-certificate-document')).toContainText(
    'not a government tax-credit certificate or proof of bank or Treasury settlement');
});


test('M-06 long Travel Tax final preview scrolls inside the modal with fixed header and footer',async ({page},info)=>{
  test.skip(!['desktop-1280','mobile-320','mobile-375'].includes(info.project.name),'Target desktop and narrow mobile layouts');
  const modal=await reachTravelPreview(page,true);
  const viewport=page.viewportSize()!;
  await page.setViewportSize({width:viewport.width,height:480});
  await modal.evaluate(async el=>{await Promise.all(el.getAnimations({subtree:true}).filter(a=>a.playState==='running').map(a=>a.finished.catch(()=>undefined)));});
  const body=modal.locator('.taxpay-modal__body');
  const header=modal.locator('.taxpay-modal__header');
  const footer=modal.locator('.taxpay-modal__footer');
  await expect(body).toBeVisible();
  await expect.poll(()=>body.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeGreaterThan(0);
  expect(await body.evaluate(el=>getComputedStyle(el).overflowY)).toMatch(/^(auto|scroll)$/);
  await body.evaluate(el=>{el.scrollTop=0;});
  const h=await header.boundingBox(),f=await footer.boundingBox();
  expect(h&&f).toBeTruthy();
  await body.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await expect.poll(()=>body.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  const last=modal.locator('#travel-mobile');
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await last.evaluate(el=>{const r=el.getBoundingClientRect(),b=el.closest('.taxpay-modal__body')!.getBoundingClientRect();return r.top>=b.top-2&&r.bottom<=b.bottom+2;})).toBe(true);
  const h2=await header.boundingBox(),f2=await footer.boundingBox();
  expect(Math.abs(h2!.y-h!.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(f2!.y-f!.y)).toBeLessThanOrEqual(2);
  await assertViewportFit(modal);
  await expect(footer.getByRole('button',{name:'Make Payment',exact:true})).toBeVisible();
});

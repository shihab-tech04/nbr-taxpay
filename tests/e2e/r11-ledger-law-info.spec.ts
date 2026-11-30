import {expect,test} from '@playwright/test';
for(const language of ['en','bn'] as const){
 test('R11 source-backed ledger law info is read-only and bounded ('+language+')',async({page,isMobile})=>{
  await page.goto('/tests/fixtures/r11-ledger.html?lang='+language);
  const panel=page.getByTestId('event-tax-ledger');
  const table=panel.getByTestId('event-ledger-table');
  const surface=isMobile?panel.locator('.taxpay-mobile-table-cards'):table;
  const recorded=surface.locator(isMobile?'li':'tbody tr').filter({hasText:'FIXTURE-RECORDED'});
  const verified=surface.locator(isMobile?'li':'tbody tr').filter({hasText:'FIXTURE-CREDIT'});
  const missing=surface.locator(isMobile?'li':'tbody tr').filter({hasText:'FIXTURE-MISSING'});
  const tip=page.getByTestId('ledger-law-tooltip');
  const info=recorded.getByTestId('ledger-law-info');
  await info.scrollIntoViewIfNeeded();
  if(isMobile)await info.tap();else await info.hover();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('Section 64');
  await expect(tip).toHaveAttribute('data-law-status','unverified');
  await expect(page.getByTestId('tax-event-details')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
  const known=verified.getByTestId('ledger-law-info');
  await known.scrollIntoViewIfNeeded();
  await known.focus();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText(language==='bn'?'১০২':'102');
  await expect(tip).toHaveAttribute('data-law-crosswalk','unverified');
  const box=await tip.boundingBox(),viewport=page.viewportSize()!;
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x+box!.width).toBeLessThanOrEqual(viewport.width+1);
  expect(box!.y+box!.height).toBeLessThanOrEqual(viewport.height+1);
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
  await expect(missing.getByTestId('ledger-law-info')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
 });
 test('R11 three pinned ledger columns remain visible without overlap ('+language+')',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Desktop table geometry only; mobile cards remain approved.');
  await page.goto('/tests/fixtures/r11-ledger.html?lang='+language);
  const table=page.getByTestId('event-ledger-table');
  const scroller=table.locator('..');
  for(const width of [768,1024,1280,1440]){
   await page.setViewportSize({width,height:850});
   await expect(table).toBeVisible();
   for(const factor of [0,0.5,1]){
    const result=await scroller.evaluate((element,f)=>{
     element.scrollLeft=(element.scrollWidth-element.clientWidth)*f;
     const view=element.getBoundingClientRect();
     const bounds=(key:string)=>{
      const cell=element.querySelector<HTMLElement>('thead [data-column-key="'+key+'"]')!;
      const r=cell.getBoundingClientRect();
      return {left:r.left,right:r.right,position:getComputedStyle(cell).position};
     };
     return {view:{left:view.left,right:view.right},event:bounds('event'),credit:bounds('credit'),balance:bounds('balance'),scroll:element.scrollWidth,client:element.clientWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
    },factor);
    expect(result.scroll).toBeGreaterThan(result.client);
    expect(result.overflow).toBeLessThanOrEqual(2);
    for(const k of ['event','credit','balance'] as const){
     expect(result[k].position).toBe('sticky');
     expect(result[k].left).toBeGreaterThanOrEqual(result.view.left-2);
     expect(result[k].right).toBeLessThanOrEqual(result.view.right+2);
    }
    expect(result.event.right).toBeLessThanOrEqual(result.credit.left+2);
    expect(result.credit.right).toBeLessThanOrEqual(result.balance.left+2);
   }
  }
  const recorded=table.locator('tbody tr').filter({hasText:'FIXTURE-RECORDED'});
  const credit=table.locator('tbody tr').filter({hasText:'FIXTURE-CREDIT'});
  await expect(recorded.locator('[data-column-key="credit"]')).toHaveText('—');
  await expect(credit.locator('[data-column-key="credit"]')).toContainText(language==='bn'?'১২,৩৪৫':'12,345');
 });
}

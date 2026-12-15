import {expect,test} from '@playwright/test';

/** User-supplied taxpayer page screenshots: preserve all real actions while
 * ensuring search, case records and payment references have one readable layout.
 * These checks operate only on the isolated fictional User1 fixture. */
for (const language of ['en','bn'] as const) {
  const tr=(en:string,bengali:string)=>language==='bn'?bengali:en;
  test('corrections and payment records use six-column shared grid in '+language,async({page},info)=>{
    const desktop=info.project.name==='desktop-1280';
    const headers=[tr('Payment head','পেমেন্ট খাত'),tr('Date & time / AY','তারিখ ও সময় / করবর্ষ'),tr('Facilitated by','সহায়তাকারী'),tr('Facilitated for','যার জন্য পরিশোধ'),tr('Status','অবস্থা'),tr('Amount (৳)','পরিমাণ (৳)')];
    for(const [route,id,searchLabel,clearLabel] of [
      ['corrections','user1-correction',tr('Search case references','বিষয়ের রেফারেন্স খুঁজুন'),tr('Clear all','সব ফিল্টার মুছুন')],
      ['certificates','user1-document',tr('Search payment references','পেমেন্ট রেফারেন্স খুঁজুন'),tr('Clear search','অনুসন্ধান মুছুন')]
    ]){
      await page.goto('/?action='+route+'&demoUser=user1&lang='+language);
      if(route==='certificates')await expect(page.getByRole('heading',{name:tr('Receipts & payment records','রসিদ ও পেমেন্ট রেকর্ড')})).toBeVisible();
      const surface=page.getByTestId(id+(desktop?'-table':'-cards'));
      const rows=surface.locator(desktop?'tbody tr':':scope > li');
      await expect(surface).toBeVisible();
      if(desktop)await expect(surface.locator('thead th')).toHaveText(headers);
      else await expect(rows.first().locator('dt')).toHaveText(headers);
      await expect(rows.first().locator('button')).toHaveCount(0);
      expect((await rows.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.getByRole('searchbox',{name:searchLabel}).fill('zz-no-matches');
      await expect(surface).toHaveCount(0);
      await page.getByRole('button',{name:clearLabel}).click();
      await expect(rows.first()).toBeVisible();
      const reference=await rows.first().getByTestId('transaction-reference').innerText();
      await rows.first().click();
      const dialog=page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(reference);
      await dialog.getByRole('button',{name:tr('Close transaction details','লেনদেনের বিস্তারিত বন্ধ করুন')}).click();
    }
  });

  test('Transactions is the single signed-in payment search in '+language,async({page},info)=>{
    await page.goto('/?action=history&demoUser=user1&lang='+language+'&trackPayment=1');
    const nav=page.getByRole('navigation',{name:tr('Activity sections','লেনদেনের বিভাগ')});
    await expect(nav.getByRole('button',{name:tr('Track payment','পেমেন্ট অনুসন্ধান')})).toHaveCount(0);
    await expect(nav.getByRole('button',{name:tr('Transactions','লেনদেনসমূহ')})).toHaveAttribute('aria-current','page');
    await expect(page.locator('.taxpayer-transaction-panel')).toBeVisible();
    await expect(page.locator('.receipt-lookup')).toHaveCount(0);
    await page.getByRole('button',{name:tr('Filter','ফিল্টার'),exact:true}).click();
    await expect(page.getByRole('combobox',{name:tr('Assessment year','করবর্ষ')})).toBeVisible();
    await expect(page.getByRole('searchbox',{name:tr('Search transaction reference','লেনদেন রেফারেন্স খুঁজুন')})).toBeVisible();
    await page.screenshot({path:'test-results/screenshots/taxpay-unified-transactions-'+language+'-'+info.project.name+'.png',fullPage:true});
    await page.goto('/?action=taxpayer_home&demoUser=user1&lang='+language);
    await expect(page.getByTestId('demo-sql-service-panel')).toHaveCount(0);
  });

}

test('desktop ledger never duplicates mobile cards under the table after changing filters',async({page})=>{
  await page.setViewportSize({width:1600,height:900});
  await page.goto('/?action=ledger&demoUser=user1&lang=en');
  const ledger=page.getByTestId('event-tax-ledger');
  await expect(ledger.locator('table.taxpay-unified-table')).toBeVisible();
  await expect(ledger.locator('.taxpay-mobile-table-cards')).toBeHidden();
  for(const filter of ['Liabilities','Credits','Payment lifecycle','Corrections','Refunds']){
    await ledger.getByRole('button',{name:filter,exact:true}).click();
    await expect(ledger.locator('table.taxpay-unified-table')).toBeVisible();
    await expect(ledger.locator('.taxpay-mobile-table-cards')).toBeHidden();
  }
});


/** A single compositional frame, not individual lookalike toolbars.
 * All four independently rendered financial registers must share the same
 * surface, header, filter/disclosure, row and footer contract at every viewport.
 */
for(const viewport of [{width:1280,height:900},{width:375,height:812}]){
  test('Office register frame is shared by the four Activity/Ledger routes at '+viewport.width+'px',async({page})=>{
    await page.setViewportSize(viewport);
    const observations:{route:string;radius:string;border:string;background:string}[]=[];
    for(const route of ['history','corrections','certificates','ledger']){
      await page.goto('/?action='+route+'&demoUser=user1&lang=en');
      const frame=page.locator('.taxpay-office-register-frame').first();
      await expect(frame).toBeVisible();
      await expect(frame.locator('.taxpay-office-register__toolbar')).toHaveCount(1);
      await expect(frame.locator('.taxpay-office-register__actions input[type="search"]')).toHaveCount(1);
      await expect(frame.locator('.taxpay-office-register__footer, .taxpay-table-pagination').first()).toBeVisible();
      if(route==='history'&&viewport.width===1280){
        const viewport=frame.locator('.taxpay-table-viewport');
        const first=frame.locator('thead th:first-child'),last=frame.locator('thead th:last-child');
        await expect(frame.locator('thead th')).toHaveCount(6);
        await first.scrollIntoViewIfNeeded();
        const [pane,firstBox]=await Promise.all([viewport.boundingBox(),first.boundingBox()]);
        expect(pane&&firstBox&&firstBox.x>=pane.x-2).toBeTruthy();
        await last.scrollIntoViewIfNeeded();
        const lastBox=await last.boundingBox();
        expect(pane&&lastBox&&lastBox.x+lastBox.width<=pane.x+pane.width+2).toBeTruthy();
        const row=frame.locator('tbody tr').first();
        const status=row.locator('[data-column-key="status"]');
        expect((await status.boundingBox())!.width).toBeGreaterThanOrEqual(100);
        expect((await row.boundingBox())!.height).toBeLessThanOrEqual(150);
        await expect(row.locator('button')).toHaveCount(0);
      }
      const computed=await frame.evaluate(el=>{
        const s=getComputedStyle(el);
        return {radius:s.borderTopLeftRadius,border:s.borderTopWidth,background:s.backgroundColor};
      });
      observations.push({route,...computed});
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      expect(overflow,route+' must not overflow the '+viewport.width+'px viewport').toBeLessThanOrEqual(2);
    }
    expect(new Set(observations.map(x=>x.radius)).size).toBe(1);
    expect(new Set(observations.map(x=>x.border)).size).toBe(1);
    expect(new Set(observations.map(x=>x.background)).size).toBe(1);
  });
}

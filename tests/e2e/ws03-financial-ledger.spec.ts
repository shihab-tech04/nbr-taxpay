import {expect,test,type Page,type Locator} from '@playwright/test';
const field=(page:Page,label:string)=>page.getByTestId('tax-event-details').locator('dl > div').filter({has:page.getByText(label,{exact:true})}).locator('dd');
async function openRow(row:Locator,page:Page){await row.click();await expect(page.getByTestId('tax-event-details')).toBeVisible();}
async function closeRow(page:Page){await page.keyboard.press('Escape');await expect(page.getByTestId('tax-event-details')).toHaveCount(0);}

test('WS03 six columns, financial-only records, pagination, filters, details and null/zero',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/tests/fixtures/ws03-ledger.html');
  const ledger=page.getByTestId('event-tax-ledger');
  const table=ledger.getByTestId('financial-ledger-table');
  await expect(table.getByRole('columnheader')).toHaveText(['Payment head','Date & time / AY','Facilitated by','Facilitated for','Status','Amount (৳)']);
  await expect(table.locator('tbody tr')).toHaveCount(10);
  await openRow(table.locator('tbody tr').first(),page);
  await expect(field(page,'Running balance (৳)')).toHaveText('৳ 0');
  await expect(field(page,'Debit (৳)')).toHaveText('—');
  await expect(field(page,'Credit (৳)')).toHaveText('৳ 100');
  await closeRow(page);
  await expect(table.locator('tbody tr').first().locator('[data-column-key="date"] span')).toHaveCount(2);
  await expect(ledger.getByRole('button',{name:'Previous',exact:true})).toBeDisabled();
  await ledger.getByRole('button',{name:'Next',exact:true}).click();
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await openRow(table.locator('tbody tr').last(),page);
  await expect(field(page,'Running balance (৳)')).toHaveText('Not available');
  await expect(page.getByTestId('tax-event-details')).toContainText('Section 64');
  await closeRow(page);
  await expect(ledger.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
  await ledger.getByRole('button',{name:'Filter',exact:true}).click();
  await ledger.getByLabel('Tax type',{exact:true}).selectOption('Income tax');
  await expect(table.locator('tbody tr')).toHaveCount(10);
  await expect(ledger.getByRole('button',{name:'Previous',exact:true})).toBeDisabled();
  await openRow(table.locator('tbody tr').filter({hasText:'TEST-0'}).first(),page);
  await expect(page.getByTestId('tax-event-details')).toContainText('TEST-0');
  await expect(page.getByTestId('tax-event-details')).toContainText('Test source');
});

test('WS03 EN/BN financial ledger does not horizontally overflow desktop',async({page})=>{
  for(const lang of ['en','bn']){
    await page.goto('/tests/fixtures/ws03-ledger.html?lang='+lang);
    for(const width of [768,1024,1280,1440,1920]){
      await page.setViewportSize({width,height:900});
      const table=page.getByTestId('financial-ledger-table');
      await expect(table).toBeVisible();
      await expect(table.getByRole('columnheader')).toHaveCount(6);
      const overflow=await table.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      expect(overflow,`${lang} ledger at ${width}px`).toBeLessThanOrEqual(2);
    }
  }
});

test('WS03 pagination resets and lifecycle retains recorded-only references',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/tests/fixtures/ws03-ledger.html');
  const ledger=page.getByTestId('event-tax-ledger');
  const table=ledger.getByTestId('financial-ledger-table');
  await ledger.getByRole('button',{name:'Next',exact:true}).click();
  await expect(ledger.getByRole('button',{name:'Page 2',exact:true})).toHaveAttribute('aria-current','page');
  await ledger.getByLabel('Rows per page').selectOption('20');
  await expect(table.locator('tbody tr')).toHaveCount(13);
  await ledger.getByLabel('Rows per page').selectOption('10');
  await expect(ledger.getByRole('button',{name:'Previous',exact:true})).toBeDisabled();
  await expect(table.locator('tbody tr')).toHaveCount(10);
  for(const label of ['Payments','Refunds','Adjustments','Corrections','Penalties','Reversals']){
    await ledger.getByRole('button',{name:label,exact:true}).click();
    await expect(table.locator('tbody tr')).toHaveCount(0);
  }
  await ledger.getByRole('button',{name:'Payment lifecycle',exact:true}).click();
  await expect(ledger.getByTestId('event-ledger-table')).toContainText('Recorded-only evidence');
  await expect(ledger.getByTestId('event-ledger-table')).toContainText('TEST-ONLY');
});

test('WS03 verified law tooltip hover, keyboard and touch does not resize row',async({page,browser})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/tests/fixtures/ws03-ledger.html');
  const row=page.getByTestId('financial-ledger-table').locator('tbody tr').first();
  await openRow(row,page);
  const detail=page.getByTestId('tax-event-details');
  const button=detail.getByTestId('ledger-law-info');
  // Playwright waits for a stable hit target, but the pre-hover geometry must
  // also be measured after the shared modal entrance animation has settled.
  await button.scrollIntoViewIfNeeded();
  await detail.evaluate(async element=>{
    // Entrance transforms can keep changing by fractions of a pixel after the
    // hit target becomes actionable. Wait for finite ancestor animations.
    const animations: Animation[]=[];
    for(let node: Element|null=element;node;node=node.parentElement){
      animations.push(...node.getAnimations().filter(animation=>{
        const end=animation.effect?.getComputedTiming().endTime;
        return end!==undefined&&Number.isFinite(end)&&animation.playState==='running';
      }));
    }
    await Promise.all(animations.map(animation=>animation.finished.catch(()=>undefined)));
  });
  let previous=await detail.boundingBox();
  let consecutive=0;
  await expect.poll(async()=>{
    const current=await detail.boundingBox();
    const stable=Boolean(current&&previous&&['x','y','width','height'].every(key=>current[key as keyof typeof current]===previous![key as keyof typeof previous]));
    previous=current;
    consecutive=stable?consecutive+1:0;
    return consecutive;
  },{intervals:[100,150,250]}).toBeGreaterThanOrEqual(3);
  const before=await detail.boundingBox();
  await button.hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  expect(await detail.boundingBox()).toEqual(before);
  await page.mouse.move(0,0);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await button.focus();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  const context=await browser.newContext({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
  try {
    const mobile=await context.newPage();
    await mobile.goto(new URL('/tests/fixtures/ws03-ledger.html',page.url()).href);
    await expect(mobile.getByTestId('financial-ledger-table')).toBeHidden();
    const card=mobile.locator('.taxpay-mobile-table-card').first();
    await card.tap();
    await mobile.getByTestId('tax-event-details').getByTestId('ledger-law-info').tap();
    await expect(mobile.getByRole('tooltip')).toBeVisible();
    expect(await mobile.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  } finally {await context.close();}
});

test('WS03 financial categories include only confirmed postings and preserve non-financial history',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/tests/fixtures/ws03-ledger.html?case=posting-types');
  const panel=page.getByTestId('event-tax-ledger');
  const table=panel.getByTestId('financial-ledger-table');
  await expect(table.locator('tbody tr')).toHaveCount(7);
  await expect(table).not.toContainText('Pending fixture');
  await expect(table).not.toContainText('Failed fixture');
  for(const [label,code] of [['Liabilities','LIABILITY_CREATED'],['Payments','PAYMENT_POSTED'],['Refunds','REFUND_POSTED'],['Adjustments','ADJUSTMENT_POSTED'],['Corrections','CORRECTION_POSTED'],['Penalties','PENALTY_POSTED'],['Reversals','REVERSAL_POSTED']]){
    await panel.getByRole('button',{name:label,exact:true}).click();
    await expect(table).toContainText(code);
    await expect(panel.getByRole('button',{name:'Previous',exact:true})).toBeDisabled();
    await expect(panel.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
  }
  await panel.getByRole('button',{name:'All',exact:true}).click();
  await panel.getByRole('button',{name:'Filter',exact:true}).click();
  await panel.getByLabel('From date',{exact:true}).fill('2026-11-24');
  await panel.getByLabel('To date',{exact:true}).fill('2026-11-25');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(panel.getByRole('button',{name:'Page 1',exact:true})).toHaveAttribute('aria-current','page');
  await panel.getByLabel('Tax head',{exact:true}).selectOption('REVERSAL_POSTED');
  await expect(table.locator('tbody tr')).toHaveCount(0);
  await expect(panel.getByText('Showing 0–0 of 0 records',{exact:true})).toBeVisible();
  await expect(panel.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
  await panel.getByRole('button',{name:'Clear all',exact:true}).click();
  await panel.getByRole('button',{name:'Payment lifecycle',exact:true}).click();
  await expect(panel.getByTestId('event-ledger-table')).toContainText('Pending fixture');
  await expect(panel.getByTestId('event-ledger-table')).toContainText('Failed fixture');
});

test('WS03 TL-09 long bilingual heads and large amounts fit populated desktop and mobile',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','One full EN/BN device matrix, not duplicate projects');
  test.setTimeout(90_000);
  for(const lang of ['en','bn']){
    await page.setViewportSize({width:1280,height:900});
    await page.goto('/tests/fixtures/ws03-ledger.html?case=layout-order&lang='+lang);
    const table=page.getByTestId('financial-ledger-table'),panel=page.getByTestId('event-tax-ledger');
    await expect(table.locator('tbody tr')).toHaveCount(10);
    await page.evaluate(()=>document.fonts.ready);
    for(const width of [768,1024,1280,1440,1920,320,375,390]){
      await page.setViewportSize({width,height:900});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),lang+' '+width+' page').toBeLessThanOrEqual(2);
      if(width>=768){
        await expect(table).toBeVisible();
        expect(await table.evaluate(el=>el.parentElement!.clientWidth<=document.documentElement.clientWidth),lang+' '+width+' table viewport').toBeTruthy();
        const last=table.locator('thead [data-column-key="amount"]');
        await last.scrollIntoViewIfNeeded();
        const [pane,box]=await Promise.all([table.locator('..').boundingBox(),last.boundingBox()]);
        expect(pane&&box&&box.x>=pane.x-2&&box.x+box.width<=pane.x+pane.width+2,JSON.stringify({lang,width,pane,box})).toBeTruthy();
        const clipped=await table.locator('tbody td').evaluateAll(cells=>cells.filter(c=>c.scrollWidth>c.clientWidth+2).map(c=>c.textContent));
        expect(clipped,lang+' '+width+' clipped cells').toEqual([]);
        const amounts=await table.locator('tbody [data-column-key="amount"]').evaluateAll(cells=>cells.map(c=>getComputedStyle(c).textAlign));
        expect(amounts.every(a=>a==='right'),lang+' '+width+' amounts').toBeTruthy();
      }else{
        await expect(table).toBeHidden();
        await expect(panel.locator('.taxpay-mobile-table-card').first()).toBeVisible();
        const clipped=await panel.locator('.taxpay-mobile-table-card').evaluateAll(cards=>cards.filter(c=>c.scrollWidth>c.clientWidth+2).map(c=>c.textContent));
        expect(clipped,lang+' '+width+' clipped cards').toEqual([]);
      }
      await page.screenshot({path:info.outputPath('ws03-long-'+lang+'-'+width+'.png')});
    }
  }
});

test('WS03 TL-12 chronological sorting, equal times, filtering, pagination and refresh',async({page})=>{
  test.setTimeout(120_000);
  const expected=[1,0,2,...Array.from({length:12},(_,i)=>i+3)];
  for(const lang of ['en','bn']){
    await page.setViewportSize({width:1440,height:900});
    await page.goto('/tests/fixtures/ws03-ledger.html?case=layout-order&lang='+lang);
    const panel=page.getByTestId('event-tax-ledger'),table=panel.getByTestId('financial-ledger-table');
    await expect(table.locator('tbody tr')).toHaveCount(10);
    const words=lang==='bn'?{next:'পরের',size:'প্রতি পৃষ্ঠায় সারি',filter:'ফিল্টার',year:'করবর্ষ অনুযায়ী লেজার',payment:'পরিশোধ',clear:'সব ফিল্টার মুছুন',lifecycle:'পেমেন্টের ধাপ'}:{next:'Next',size:'Rows per page',filter:'Filter',year:'Filter ledger by year',payment:'Payments',clear:'Clear all',lifecycle:'Payment lifecycle'};
    const ids=async()=>table.locator('tbody [data-column-key="payment"]').evaluateAll(cells=>cells.map(cell=>Number(cell.textContent?.match(/ORDER-(\d+)/)?.[1])));
    const readBalances=async(count:number)=>{const values:string[]=[];for(let i=0;i<count;i++){await openRow(table.locator('tbody tr').nth(i),page);values.push(await field(page,lang==='bn'?'চলতি ব্যালেন্স (৳)':'Running balance (৳)').innerText());await closeRow(page);}return values;};
    expect(await ids()).toEqual(expected.slice(0,10));
    const balances=await readBalances(10);
    await panel.getByRole('button',{name:words.next,exact:true}).click();
    await expect(table.locator('tbody tr')).toHaveCount(5);
    expect(await ids()).toEqual(expected.slice(10));
    await panel.getByLabel(words.size).selectOption('20');
    await expect(table.locator('tbody tr')).toHaveCount(15);
    expect(await ids()).toEqual(expected);
    expect(await readBalances(10)).toEqual(balances);
    await panel.getByRole('button',{name:words.filter,exact:true}).click();
    await panel.getByRole('combobox',{name:words.year}).selectOption('2025-2026');
    await expect(table.locator('tbody tr')).toHaveCount(12);
    expect(await ids()).toEqual(expected.slice(0,12));
    await panel.getByRole('button',{name:words.payment,exact:true}).click();
    await expect(table.locator('tbody tr')).toHaveCount(6);
    expect(await ids()).toEqual([0,2,4,6,8,10]);
    await panel.getByRole('button',{name:words.clear,exact:true}).click();
    await panel.getByRole('button',{name:words.lifecycle,exact:true}).click();
    const life=panel.getByTestId('event-ledger-table');
    await expect(life.locator('tbody tr')).toHaveCount(3);
    const titles=await life.locator('tbody [data-column-key="payment"]').allTextContents();
    expect(titles.map(v=>Number(v.match(/Recorded-only (\d)/)?.[1]))).toEqual([1,0,2]);
    await page.reload();
    await expect(table.locator('tbody tr')).toHaveCount(10);
    expect(await ids()).toEqual(expected.slice(0,10));
  }
});

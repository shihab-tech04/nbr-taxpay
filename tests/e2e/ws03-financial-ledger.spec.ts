import {expect,test} from '@playwright/test';

test('WS03 seven columns, financial-only records, pagination, filters, details and null/zero',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/tests/fixtures/ws03-ledger.html');
  const ledger=page.getByTestId('event-tax-ledger');
  const table=ledger.getByTestId('financial-ledger-table');
  await expect(table.getByRole('columnheader')).toHaveText(['Date / time','Assessment year','Tax type','Tax head / section','Debit (৳)','Credit (৳)','Running balance (৳)']);
  await expect(table.locator('tbody tr')).toHaveCount(10);
  await expect(table.locator('tbody tr').first().locator('[data-column-key="financialBalance"]')).toHaveText('৳ 0');
  await expect(table.locator('tbody tr').first().locator('[data-column-key="financialDebit"]')).toHaveText('—');
  await expect(table.locator('tbody tr').first().locator('[data-column-key="date"] > span')).toHaveCount(2);
  await expect(ledger.getByRole('button',{name:'Previous',exact:true})).toBeDisabled();
  await ledger.getByRole('button',{name:'Next',exact:true}).click();
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await expect(table.locator('tbody tr').last().locator('[data-column-key="financialBalance"]')).toHaveText('Not available');
  await expect(table.locator('tbody tr').last().getByTestId('ledger-law-info')).toHaveCount(0);
  await expect(ledger.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
  await ledger.getByRole('button',{name:'Filter',exact:true}).click();
  await ledger.getByLabel('Tax type',{exact:true}).selectOption('Income tax');
  await expect(table.locator('tbody tr')).toHaveCount(10);
  await expect(ledger.getByRole('button',{name:'Previous',exact:true})).toBeDisabled();
  await table.getByRole('button',{name:'Tax withheld at source',exact:true}).first().click();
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
      await expect(table.getByRole('columnheader')).toHaveCount(7);
      const overflow=await table.evaluate(el=>el.parentElement!.scrollWidth-el.parentElement!.clientWidth);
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
  const button=row.getByTestId('ledger-law-info');
  const before=await row.boundingBox();
  await button.hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  expect(await row.boundingBox()).toEqual(before);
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
    await card.getByTestId('ledger-law-info').tap();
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

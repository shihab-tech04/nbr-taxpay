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
    await page.setViewportSize({width:1440,height:900});
    await page.goto('/tests/fixtures/ws03-ledger.html?lang='+lang);
    const table=page.getByTestId('financial-ledger-table');
    await expect(table).toBeVisible();
    const overflow=await table.evaluate(el=>el.parentElement!.scrollWidth-el.parentElement!.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  }
});

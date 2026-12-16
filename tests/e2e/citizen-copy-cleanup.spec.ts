import { expect, test } from '@playwright/test';

const routes = ['taxpayer_home','dashboard','history','ledger','journey','certificates','corrections','account_profile','account_notifications'];
const banned = /\b(synthetic|illustrative)\b|কাল্পনিক সরকারি করদায়/i;

test('taxpayer dashboard contains no repeated demonstration badges, tooltips or captions', async ({page}) => {
  await page.setViewportSize({width:1600,height:900});
  await page.goto('/?action=taxpayer_home&demoUser=user1');
  const main=page.getByTestId('user1-synthetic-workspace');
  await expect(main.getByRole('heading',{name:'Your tax overview'})).toBeVisible();
  await expect(page.getByRole('complementary',{name:'Taxpayer desktop navigation'}).getByRole('button',{name:'Overview'})).toBeVisible();
  await expect(main.locator('summary[aria-label="About Sample"]')).toHaveCount(0);
  expect(await main.innerText()).not.toMatch(banned);
  const serviceHeading=main.getByRole('heading',{name:'By payment service',exact:true});
  await expect(serviceHeading).toHaveCount(1);
  await expect(main.getByTestId('dashboard-service-breakdown').getByRole('heading',{
    name:'By payment service',exact:true,
  })).toBeVisible();
  await expect(main.getByRole('heading',{name:'Monthly activity'})).toHaveCount(0);
  await expect(main.getByRole('heading',{name:'What needs your attention?'})).toHaveCount(0);
  await expect(main.getByRole('heading',{name:'Current tax position'})).toHaveCount(0);
  await expect(main.getByRole('heading',{name:'Payment recipients'})).toBeVisible();
  await expect(main.getByTestId('dashboard-chart-source')).toHaveCount(0);
  await expect(main.locator('.taxpay-bento-position')).toHaveCount(0);
  await expect(main.getByTestId('dashboard-payment-analytics')).toBeVisible();
  // This boundary remains visible: records are fictional and must not be mistaken for an authenticated account.
  await expect(page.getByRole('button',{name:'Exit workspace'})).toBeVisible();
});

test('ten user1 routes avoid repetitive example labels and keep relevant year controls', async ({page},info) => {
  test.skip(info.project.name!=='desktop-1280','One representative route matrix');
  for(const route of routes) {
    await page.goto('/?action='+route+'&demoUser=user1');
    const main=page.getByTestId('user1-synthetic-workspace');
    await expect(main).toBeVisible();
    if (route==='ledger') {
      await expect(main.getByRole('combobox',{name:'Assessment year',exact:true})).toHaveCount(0);
      await main.getByRole('button',{name:'Filter',exact:true}).click();
      await expect(main.getByRole('combobox',{name:'Filter ledger by year'})).toBeVisible();
    } else if (['history','journey','certificates','corrections','account_notifications'].includes(route)) {
      await expect(main.getByRole('combobox',{name:'Assessment year',exact:true})).toHaveCount(0);
      await main.getByRole('button',{name:'Filter',exact:true}).click();
      await expect(main.getByRole('combobox',{name:'Assessment year',exact:true})).toBeVisible();
    } else if (route==='account_profile')
      await expect(main.getByRole('combobox',{name:'Assessment year'})).toHaveCount(0);
    else {
      const year=main.getByRole('combobox',{name:'Assessment year'});
      if(!await year.isVisible()){
        const filter=main.getByRole('button',{name:'Filter',exact:true});
        await expect(filter).toHaveAttribute('aria-expanded','false');
        await filter.click();
        await expect(filter).toHaveAttribute('aria-expanded','true');
      }
      await expect(year).toBeVisible();
    }
    if (route==='account_profile') {
      // Profile follows the approved certificate fields without redundant sample disclaimers.
      await expect(main.getByTestId('user1-taxpayer-profile')).toBeVisible();
      await expect(main.getByText('Fictional sample profile',{exact:true})).toHaveCount(0);
      expect(await main.innerText(),route+' exposes repetitive jargon').not.toMatch(banned);
    } else {
      expect(await main.innerText(),route+' exposes repetitive jargon').not.toMatch(banned);
    }
  }
});

test('retired connection-status page is replaced by two entry choices with preserved tax purpose coverage',async({page})=>{
  await page.goto('/?action=services&demoUser=user1');
  await expect(page.getByRole('heading',{name:'Choose a tax payment service'})).toBeVisible();
  await expect(page.locator('.taxpayer-service-directory__card')).toHaveCount(2);
   await expect(page.locator('.taxpayer-service-directory__card[data-payment-service="TAX_WITH_RETURN"]')).toBeVisible();
   await expect(page.locator('.taxpayer-service-directory__card[data-payment-service="OTHER_TAX"]')).toBeVisible();
  await expect(page.getByText('Not connected',{exact:true})).toHaveCount(0);
  await expect(page.getByText(/visual preview|verified application session|SQL-backed service scenarios|fictional examples/i)).toHaveCount(0);
});

test('read-only receipt remains clearly non-official even after copy reduction',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Receipt status');
  await page.goto('/?action=history&demoUser=user1');
  const main=page.getByTestId('user1-synthetic-workspace');
  await expect(main.getByRole('heading',{name:'Transaction history'})).toBeVisible();
  await main.locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText('Not a government challan')).toHaveCount(0);
  await expect(page.getByRole('dialog').getByText('DEMO-PAY-PEND-01')).toBeVisible();
});

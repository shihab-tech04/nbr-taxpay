import { setWorkspaceLanguage } from './workspace-language';
import { mockPublishedBannerCms } from './mock-published-banners';
import { expect, test } from '@playwright/test';

test('taxpayer dashboard uses compact labels, no backend essays and no invented tax balance',async({page},info)=>{
  test.skip(info.project.name!=='mobile-375','Run full copy journey on one mobile viewport');
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await expect(page.getByText('Demo',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Payment composition'})).toBeVisible();
  await expect(page.getByRole('region',{name:'Payment records summary'})).toContainText('Recorded income tax');
  await expect(page.getByText(/verified liability and tax credit not connected|visual preview/i)).toHaveCount(0);
  await expect(page.getByText('Demo scenario', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Exit demonstration account', { exact: false })).toHaveCount(0);
  await expect(page.getByText('DEMO-TIN-001', { exact: false })).toHaveCount(0);
  await expect(page.getByText('This demonstration has no verified account-specific ledger owner')).toHaveCount(0);
  await expect(page.getByText('Sample profile · not a verified taxpayer')).toHaveCount(0);
  await expect(page.getByText('Preview only · No payments or government receipts issued.')).toHaveCount(0);
  await expect(page.getByText('Taxpayer workspace · sample profile')).toHaveCount(0);
  await expect(page.getByText('Why are balances unavailable?')).toHaveCount(0);
  await page.getByRole('button',{name:'Travel tax',exact:true}).click();
  await expect(page.getByRole('button',{name:'Travel tax',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await expect(page.getByText('Live assessments, Treasury settlements, eTDS records')).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'TDS & advance tax'})).toBeVisible();
  const compactMenu=page.locator('.citizen-corners').getByRole('button',{name:'Open menu'});
  if(await compactMenu.isVisible()) await compactMenu.click();
  else await page.locator('.citizen-header').getByRole('button',{name:'Open menu'}).click();
  await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'বাংলা'}).click();
  await page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('button',{name:'বন্ধ করুন'}).click();
  await expect(page.getByRole('heading',{name:'সংক্ষিপ্ত বিবরণ'})).toBeVisible();
  await expect(page.getByText('প্রকৃত কর নির্ধারণ, ট্রেজারি জমা, ই-টিডিএস')).toHaveCount(0);
});

test('tax journey has no fabricated completed legal obligations, dates or Treasury credit',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','One navigation and content regression');
  test.slow();
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await page.getByRole('button',{name:'Full payment journey'}).click();
  await expect(page.getByRole('heading',{name:'My tax journey'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Related services',exact:true})).toHaveCount(0);
  await expect(page.getByText(/Requirement fulfilled|Section 154 requirement fulfilled|Due: 15 Dec 2025|Deadline: 30 Nov 2025|SCROLLED|ACTION DUE/)).toHaveCount(0);

  const viewports=[320,375,390,768,1280,1920];
  const copy={en:{nav:'Activity sections',journey:'My tax journey',transactions:'Transactions',
    journeyTab:'Tax journey',corrections:'Issues & corrections',receipts:'Receipts & certificates'},
    bn:{nav:'লেনদেনের বিভাগ',journey:'আমার কর কার্যক্রম',transactions:'লেনদেনসমূহ',
      journeyTab:'কর যাত্রা',corrections:'সমস্যা ও সংশোধন',receipts:'রসিদ ও সনদপত্র'}};
  for(const language of ['en','bn'] as const){
    for(const width of viewports){
      await page.setViewportSize({width,height:900});
      await page.goto('/?action=journey&demoUser=user1&lang='+language);
      await expect(page.getByRole('heading',{name:copy[language].journey})).toBeVisible();
      const tabs=page.getByRole('navigation',{name:copy[language].nav});
      await expect(tabs).toBeVisible();
      for(const label of [copy[language].transactions,copy[language].journeyTab,
        copy[language].corrections,copy[language].receipts]){
        await expect(tabs.getByRole('button',{name:label,exact:true})).toBeVisible();
      }
      await expect(tabs.getByRole('button',{name:copy[language].journeyTab,exact:true}))
        .toHaveAttribute('aria-current','page');
      await expect(page.getByRole('heading',{name:language==='en'?'Related services':'সংশ্লিষ্ট সেবা',exact:true})).toHaveCount(0);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      if(width===320){
        await tabs.getByRole('button',{name:copy[language].transactions,exact:true}).click();
        await expect(page.getByRole('navigation',{name:copy[language].nav})
          .getByRole('button',{name:copy[language].transactions,exact:true})).toHaveAttribute('aria-current','page');
        await page.getByRole('navigation',{name:copy[language].nav})
          .getByRole('button',{name:copy[language].journeyTab,exact:true}).click();
        await expect(page.getByRole('heading',{name:copy[language].journey})).toBeVisible();
      }
    }
  }
});

test('public information copy is concise and bilingual while preserving payment safety',async({page},info)=>{
 test.skip(info.project.name!=='mobile-320','One bilingual content runner');
 await page.goto('/?action=landing');
 const home2=page.getByTestId('home2-root');
 await expect(home2).toBeVisible();
 await expect(home2.getByRole('heading',{name:'Pay and Manage Your Taxes Digitally'})).toBeVisible();
 await expect(page.locator('footer').getByText('No government payments or challans are issued here.')).toHaveCount(0);
 await expect(page.getByText('Prototype status')).toHaveCount(0);
 await setWorkspaceLanguage(page,'bn');
 await expect(home2.getByRole('heading',{name:'ডিজিটালভাবে কর পরিশোধ ও পরিচালনা করুন'})).toBeVisible();
 await page.goto('/?action=travel');
 await expect(page.getByRole('heading',{name:'Travel tax'})).toBeVisible();
 await expect(page.getByText(/Rates and exemptions are not verified/)).toHaveCount(0);
});


 // Banner-dependent browser checks use explicitly published CMS rows;
// unavailable CMS must not revive unpublished bundled artwork.
test.beforeEach(async ({ page }) => { await mockPublishedBannerCms(page); });

test('portaled SearchableSelect options, ledger filters and legal tooltips maintain >= 14px readability',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Verify typography contract on desktop');
  await page.goto('/?action=landing&lang=en',{waitUntil:'domcontentloaded'});
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await page.goto('/?action=home-2&lang=en');
  await page.locator('[data-benefit="payments"]').click();
  const payDialog=page.getByRole('dialog',{name:'Pay Tax'});
  await payDialog.getByRole('button',{name:'Walk-in Payment'}).click();
  await payDialog.getByTestId('unified-tin-input').fill('222222222222');
  await payDialog.getByRole('button',{name:'Search taxpayer TIN'}).click();
  await payDialog.getByRole('button',{name:'Add taxpayer'}).click();
  await payDialog.getByRole('button',{name:'Continue to Payment Head'}).click();
  const returnGroup=payDialog.getByTestId('unified-v5-return-group');
  await returnGroup.locator('summary').click();
  const lawInfo=returnGroup.getByTestId('payment-head-law-info').first();
  await lawInfo.click();
  const lawTooltip=page.getByTestId('payment-head-law-tooltip');
  await expect(lawTooltip).toBeVisible();
  expect(await lawTooltip.evaluate(el=>parseFloat(window.getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
  await lawInfo.focus();
  await expect(lawTooltip).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/?action=home-2&lang=en',{waitUntil:'domcontentloaded'});
  await page.getByTestId('home2-root').getByRole('button',{name:'Other Tax'}).click();
  await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button',{name:'Walk-in Payment'}).click();
  await page.getByTestId('other-tax-chooser').getByRole('button',{name:/Gift Tax/i}).click();
  const giftDialog=page.getByRole('dialog',{name:/Gift Tax/i});
  await expect(giftDialog).toBeVisible();
  const donor=giftDialog.getByTestId('gift-donor-section');
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button',{name:/Search donor/i}).click();
  await donor.getByRole('button',{name:/Add donor/i}).click();
  const donee=giftDialog.getByTestId('gift-donee-section');
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button',{name:/Search donee/i}).click();
  await donee.locator('#gift-donee-relationship').click();
  const portalPopup=page.locator('[data-searchable-popup-id]');
  await expect(portalPopup).toBeVisible();
  const options=portalPopup.getByRole('option');
  await expect(options.first()).toBeVisible();
  const listItems=portalPopup.locator('li');
  const optionItems=portalPopup.locator('li[role="option"]');
  const presentationItems=portalPopup.locator('li[role="presentation"]');
  await expect(optionItems).toHaveCount(await options.count());
  await expect(portalPopup.locator('li:not([role="option"]):not([role="presentation"])')).toHaveCount(0);
  await expect(listItems).toHaveCount(await options.count()+await presentationItems.count());
  const minPortalFont=await listItems.evaluateAll(nodes=>Math.min(...nodes.map(n=>parseFloat(window.getComputedStyle(n).fontSize))));
  expect(minPortalFont).toBeGreaterThanOrEqual(14);

  // Render the existing test-only confirmed postings to exercise the ledger
  // table and its filters without relying on an account's financial records.
  await page.goto('/tests/fixtures/ws03-ledger.html?lang=en',{waitUntil:'domcontentloaded'});
  const ledger=page.getByTestId('event-tax-ledger');
  await expect(ledger).toBeVisible();
  const financialTable=ledger.getByTestId('financial-ledger-table');
  await expect(financialTable.getByRole('columnheader')).toHaveCount(6);
  await expect(ledger.locator('table thead th')).toHaveCount(6);
  const filterTabs=ledger.getByRole('navigation',{name:'Event categories'}).getByRole('button');
  await expect(filterTabs.first()).toBeVisible();
  const visualTabs=ledger.locator('.taxpay-table-tabs button');
  await expect(visualTabs).toHaveCount(await filterTabs.count());
  const filterTabFont=await visualTabs.evaluateAll(nodes=>Math.min(...nodes.map(n=>parseFloat(window.getComputedStyle(n).fontSize))));
  expect(filterTabFont).toBeGreaterThanOrEqual(14);
});

import {expect,test} from '@playwright/test';
import type { Page } from '@playwright/test';

// Preserve bilingual assertions while using the navigation control visible at each width.
async function switchTaxpayerToBangla(page: Page) {
  const rail=page.getByRole('complementary',{name:'Taxpayer desktop navigation'});
  if(await rail.isVisible()){
    await rail.getByRole('button',{name:'বাংলা'}).click();
    return;
  }
  // Activity's compact mobile shell hides the standard header. Use its
  // visible corner-menu trigger instead of waiting on an inert header.
  const openMenu=page.getByRole('button',{name:'Open menu'}).filter({visible:true}).first();
  if(await openMenu.isVisible()){
    await openMenu.click();
    await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'বাংলা'}).click();
    await page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('button',{name:'বন্ধ করুন'}).click();
    return;
  }
  await page.getByRole('button',{name:'বাংলা'}).filter({visible:true}).first().click();

}

test('Original Home retains its public information hub and header Login',async({page})=>{
 await page.goto('/?action=landing');
 await expect(page.locator('#public-home-title')).toBeVisible();
 await expect(page.getByTestId('home2-root').getByRole('banner').getByRole('button',{name:'Log in'})).toBeVisible();
 await expect(page.locator('.home2-slider2__actions').getByRole('link',{name:'Login'})).toHaveCount(0);
 await expect(page.getByTestId('home2-pay')).toBeVisible();
 await expect(page.locator('.office-auth')).toHaveCount(0);
 await expect(page.locator('#public-how-it-works')).toBeHidden();
});

test('sample taxpayer home never invents personal ledger credit',async({page})=>{
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await expect(page.getByText('Recognized TDS / AIT')).toBeVisible();
  await expect(page.getByText(/verified liability and tax credit not connected/i)).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Payment composition'})).toBeVisible();
  await expect(page.getByText('Total Payments (FY 2024-26):')).toHaveCount(0);
  await expect(page.getByText('Q1 Deposited')).toHaveCount(0);
  const rail=page.getByRole('complementary',{name:'Taxpayer desktop navigation'});
  if(await rail.isVisible()) await expect(rail.getByRole('button',{name:'Pay Tax menu'})).toBeVisible();
  else await expect(page.locator('.citizen-mobile-menu-trigger')).toBeVisible();
});
test('taxpayer mobile home and activity support Bangla without overflows',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await switchTaxpayerToBangla(page);
  await expect(page.getByRole('heading',{name:'সংক্ষিপ্ত বিবরণ'})).toBeVisible();
  await expect(page.getByText(/স্বীকৃত টিডিএস \/ এআইটি/)).toBeVisible();
  await expect(page.getByText(/যাচাইকৃত করদায় ও ক্রেডিট সংযুক্ত নয়/)).toHaveCount(0);
  const width=await page.evaluate(()=>document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(322);
  await page.getByRole('button',{name:'লেনদেনের ইতিহাস খুলুন'}).click();
  await expect(page.getByRole('heading',{name:'পেমেন্ট ও লেনদেন'})).toBeVisible();
  await expect(page.getByLabel('পেমেন্ট খুঁজুন')).toBeVisible();
  await page.getByRole('button',{name:'ফিল্টার',exact:true}).click();
  await expect(page.getByLabel('করবর্ষ')).toBeVisible();
  await expect(page.getByLabel('পেমেন্টের ধরন')).toBeVisible();
});
test('sample payment activity retains filtering and does not assert tax-credit owner',async({page})=>{
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await page.getByRole('button',{name:'Open transaction history'}).click();
  await expect(page.getByRole('heading',{name:'Payments & activity'})).toBeVisible();
  await expect(page.getByText('Activity overview',{exact:true})).toBeVisible();
  await expect(page.getByText('Personal tax credit recognized')).toHaveCount(0);
  await page.getByLabel('Search payments').fill('THIS-REFERENCE-DOES-NOT-EXIST');
  await expect(page.getByText('No matching records')).toBeVisible();
  await expect(page.getByRole('button',{name:'Export records'})).toBeDisabled();
});


test('public mobile keeps routes in the menu and uses a top-right Help icon with floating Pay',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?action=landing');
 const home2Dock=page.getByTestId('home2-root').getByRole('navigation',{name:'Home'});
 await expect(home2Dock).toBeVisible();
 await expect(home2Dock.getByRole('button',{name:'Home'})).toBeVisible();
 await expect(home2Dock.getByRole('button',{name:'Pay income tax'})).toBeVisible();
 await expect(home2Dock.getByRole('button',{name:'Guide'})).toBeVisible();
 await expect(home2Dock.getByRole('button',{name:'Report'})).toBeVisible();
 await expect(page.getByTestId('home2-help-trigger')).toBeVisible();
 await page.goto('/?action=user_guide');
 await expect(page.locator('.public-home-header')).toBeHidden();
 await expect(page.locator('.citizen-header')).toBeVisible();
 const publicDock=page.getByRole('navigation',{name:'Mobile primary navigation'});
 await expect(publicDock).toBeVisible();
 await expect(publicDock.getByRole('button',{name:'Home'})).toBeVisible();
 await expect(publicDock.getByRole('button',{name:'Payment Status'})).toBeVisible();
 await expect(publicDock.getByRole('button',{name:'Help'})).toBeVisible();
 await expect(publicDock.locator('.citizen-bottom-nav__item')).toHaveCount(3);
 await expect(page.getByRole('button',{name:'Chat support'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Pay — select payment type'})).toHaveClass(/citizen-pay--guest-floating/);
 await page.getByRole('button',{name:'Open menu'}).click();
 const menu=page.getByRole('dialog',{name:'Services & menu'});
 await expect(menu.getByRole('button',{name:'Home'})).toBeVisible();
 await expect(menu.getByRole('button',{name:'Payment Status'})).toBeVisible();
 await expect(menu.getByRole('button',{name:'Help'})).toBeVisible();
 await expect(menu.getByRole('button',{name:'Beneficiaries'})).toHaveCount(0);
 await page.keyboard.press('Escape');
 await expect(menu).toHaveCount(0);
});

test('obligations dashboard cannot assert fictional credits, demand or paid instalments',async({page})=>{
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await expect(page.locator('.taxpay-bento-hero__actions').getByRole('button',{name:'Travel tax',exact:true})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'TDS & advance tax'})).toBeVisible();
  await expect(page.getByText('Available for e-Return AY 2025-2026')).toHaveCount(0);
  await expect(page.getByText('৳ 47,400')).toHaveCount(0);
  await expect(page.getByText('PAID & SCROLLED')).toHaveCount(0);
  await switchTaxpayerToBangla(page);
  await expect(page.getByRole('heading',{name:'সংক্ষিপ্ত বিবরণ'})).toBeVisible();
});

test('certificate previews stay non-official, match the selected type and localize in Bengali',async({page},testInfo)=>{
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await page.getByRole('button',{name:'Open transaction history'}).click();
  await page.getByRole('navigation',{name:'Activity sections'}).getByRole('button',{name:'Receipts & certificates'}).click();

  await expect(page.getByRole('heading',{name:'Receipts & payment records'})).toBeVisible();
  const register=page.getByTestId('account-certificate-record-register');
  await expect(register).toBeVisible();
  const recordSearch=register.getByRole('searchbox',{name:'Find a payment record'});
  await recordSearch.fill('unmatched-record');
  await expect(recordSearch).toHaveValue('unmatched-record');
  await register.getByRole('button',{name:'Clear search'}).click();
  await expect(recordSearch).toHaveValue('');
  await expect(page.getByRole('heading',{name:'Annual payment summary'})).toBeVisible();
  await expect(page.getByText('No official certificate is issued from this demonstration.')).toHaveCount(0);
  await expect(page.getByText('Statutory certificates generated directly from Government Treasury deposit scrolls.')).toHaveCount(0);
  await expect(page.getByText('In Good Standing')).toHaveCount(0);
  await expect(page.getByText('Deputy Commissioner of Taxes')).toHaveCount(0);

  await page.getByRole('button',{name:'Withholding deposit summary',exact:true}).click();
  const documentModal = page.getByRole('dialog',{name:'Certificate summary'});
  await expect(documentModal.locator('[data-testid="certificate-summary-document"]')).toBeVisible();
  await expect(documentModal.getByRole('heading',{name:'Withholding deposit summary'})).toBeVisible();
  await expect(documentModal.getByText('Deductee ownership')).toBeVisible();
  await expect(documentModal.getByText('Not verified',{exact:true}).first()).toBeVisible();
  await expect(documentModal.locator('.taxpay-modal__footer .receipt-view__actions')).toBeVisible();
  await expect(documentModal.getByRole('button',{name:'Back to search'})).toHaveCount(0);
  // A selected preview with no source-backed rows is informational only.
  // Genuine populated HTML export is covered by receiptDocumentExportBranding.
  await expect(documentModal.getByRole('button',{name:'Download'})).toBeDisabled();
  await expect(documentModal.getByRole('button',{name:'Print summary'})).toBeDisabled();
  // Empty readback displays “—”; a failed backend read displays “Unavailable”.
  // Neither is a zero-value or exportable certificate.
  await expect(documentModal.locator('.receipt-view__amount strong')).toHaveText(/^(—|Unavailable)$/);
  await documentModal.getByRole('button',{name:'Close modal'}).click();
  await expect(documentModal).toHaveCount(0);

  await switchTaxpayerToBangla(page);
  await expect(page.getByRole('heading',{name:'রসিদ ও পেমেন্ট রেকর্ড'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'উৎসে কর জমার সারসংক্ষেপ'})).toBeVisible();
  await page.getByRole('button',{name:'উৎসে কর জমার সারসংক্ষেপ',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'সনদের সারসংক্ষেপ'}).locator('[data-testid="certificate-summary-document"]')).toBeVisible();
  await expect(page.getByText('এই প্রদর্শনী থেকে কোনো সরকারি সনদ ইস্যু করা হয় না।')).toHaveCount(0);

  if (testInfo.project.name === 'mobile-320' || testInfo.project.name === 'desktop-1280') {
    await page.screenshot({path:`test-results/screenshots/certificate-preview-bn-${testInfo.project.name}.png`,fullPage:false});
  }
});


test('home omits retired payment tutorial while keeping the full guest payment entry',async({page})=>{
 await page.goto('/?action=landing');
 await expect(page.locator('#public-how-it-works, #public-faq')).toHaveCount(0);
 await expect(page.locator('.public-payment-path__steps > li')).toHaveCount(0);
 await expect(page.locator('.public-info-topic')).toHaveCount(0);
 await expect(page.getByTestId('home2-pay')).toBeVisible();
 await expect(page.getByRole('heading',{name:'Guest Income Tax Payment'})).toHaveCount(0);
 await page.goto('/?action=guest');
 await expect(page.getByRole('heading',{name:'Guest Income Tax Payment'})).toBeVisible();
});

test('dashboard CSV export keeps Sohojkor branding and localized column labels',async({page},info)=>{
  test.skip(!['desktop-1280','mobile-375'].includes(info.project.name),'WS4 desktop/mobile CSV parity');
  // URL-selected demoUser profiles deliberately cannot read public preview receipts.
  // Use the existing uncredentialed taxpayer design preview, not user1's isolated scenario.
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button',{name:'Explore taxpayer workspace'}).click();
  await page.getByRole('combobox',{name:'Assessment year'}).selectOption('2025-2026');
  const englishExport=page.getByRole('button',{name:'Export CSV'});
  await expect(englishExport).toBeEnabled();
  const [english]=await Promise.all([page.waitForEvent('download'),englishExport.click()]);
  expect(english.suggestedFilename()).toBe('Sohojkor_transactions.csv');
  const englishCsv=await (await import('node:fs/promises')).readFile(await english.path(),'utf8');
  expect(englishCsv).toContain('"Reference","Category","Assessment year","Amount ৳","Treasury status"');

  await switchTaxpayerToBangla(page);
  await expect(page.getByRole('heading',{name:'সংক্ষিপ্ত বিবরণ'})).toBeVisible();
  const banglaExport=page.getByRole('button',{name:'CSV রপ্তানি'});
  await expect(banglaExport).toBeEnabled();
  const [bangla]=await Promise.all([page.waitForEvent('download'),banglaExport.click()]);
  expect(bangla.suggestedFilename()).toBe('Sohojkor_transactions.csv');
  const banglaCsv=await (await import('node:fs/promises')).readFile(await bangla.path(),'utf8');
  expect(banglaCsv).toContain('"রেফারেন্স","কর পরিশোধের ধরন","করবর্ষ","পরিমাণ ৳","ট্রেজারি অবস্থা"');
});

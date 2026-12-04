import {openTaxpayerPayTax} from './taxpayer-travel-menu-helper';
import { fillTravelDetails, fillForeignPassenger } from './travel-tax-test-helper';
import { expect, test } from '@playwright/test';
import { enterTaxPayService } from './pay-tax-entry-helper';
import AxeBuilder from '@axe-core/playwright';
import {blockDisconnectedFunctions,DISCONNECTED_DEMO_REPOSITORY_KEY} from './disconnected-demo-fixtures';

const pageWidth = async (page: import('@playwright/test').Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

const expectResponsiveReceipt = async (page: import('@playwright/test').Page, projectName: string, language: 'bn' | 'en' = 'bn', embedded = false) => {
  const certificate=page.getByTestId('payment-certificate-document');
  await expect(certificate.getByTestId('universal-certificate-header')).toBeVisible();
  await expect(certificate.getByTestId('certificate-simulation-disclaimer')).toHaveCount(0);
  const narrow=page.viewportSize()!.width<=650;
  if(narrow){
    await expect(certificate.getByTestId('payment-certificate-mobile-lines')).toBeVisible();
    await expect(certificate.getByTestId('payment-certificate-allocation-table')).toBeHidden();
  }else{
    await expect(certificate.getByTestId('payment-certificate-allocation-table')).toBeVisible();
    await expect(certificate.getByTestId('payment-certificate-mobile-lines')).toBeHidden();
  }
};

test('public knowledge hub and sample taxpayer home stay coherent in EN/BN at approved widths', async ({ page }, info) => {
  const viewport = info.project.name;
  const maxWidth = viewport === 'mobile-320' ? 322 : viewport === 'mobile-375' ? 377 : 1282;
  const takeEvidence = async (name: string) => {
    if (viewport === 'mobile-320' || viewport === 'desktop-1280') {
      await page.evaluate(() => window.scrollTo(0, 0));
      if (await page.locator('.public-home-header').isVisible()) {
        await expect(page.locator('.public-home-header')).toBeVisible();
      } else {
        await expect(page.locator('.citizen-header')).not.toHaveClass(/citizen-header--hidden/);
        await expect(page.locator('.citizen-header')).toHaveCSS('transform', 'none');
        await expect(page.locator('.citizen-corners')).toHaveCount(0);
      }
      await page.screenshot({ path: 'docs/acceptance-evidence/2026-10-12/' + name + '-' + viewport + '.png', fullPage: false });
    }
  };
  const audit = async () => {
    const results = await new AxeBuilder({ page }).include('main')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.flatMap(node => node.target) }))).toEqual([]);
  };
  const switchToBangla = async () => {
    // Public header keeps its language control. Taxpayer mobile places it
    // under Navigation, while desktop retains the header utility.
    // Reset the scroll-aware header before using its current-viewport control.
    // This also asserts that the expanded header returns on an upward scroll.
    if (!(await page.locator('.public-home-header').isVisible())) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.locator('.citizen-header')).not.toHaveClass(/citizen-header--hidden/);
    }
    if (await page.locator('.public-home-header').isVisible()) {
      await page.locator('.public-home-header').getByRole('button',{name:'বাংলা'}).click();
      return;
    }
    if (await page.locator('.citizen-mobile-menu-trigger').isVisible()) {
      await page.locator('.citizen-mobile-menu-trigger').click();
      await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'বাংলা'}).click();
      await page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('button',{name:'বন্ধ করুন'}).click();
      return;
    }
    const rail=page.getByRole('complementary',{name:'Taxpayer desktop navigation'});
    if (await rail.isVisible()) {
      await rail.getByRole('button',{name:'বাংলা'}).click();
      return;
    }
    if (await page.locator('.citizen-corners').count()) {
      await page.locator('.citizen-corners').getByRole('button',{name:'Open menu'}).click();
      await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'বাংলা'}).click();
      await page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('button',{name:'বন্ধ করুন'}).click();
      return;
    }
    await page.locator('.citizen-header').getByRole('button',{name:'বাংলা'}).click();
  };

  await page.goto('/?action=landing');
  await expect(page.locator('#public-home-title')).toBeVisible();
  await expect(page.locator('#public-how-it-works')).toBeHidden();
  await expect(page.locator('.public-payment-path__steps li')).toHaveCount(0);
  await expect(page.locator('#public-faq')).toBeHidden();
  await expect(page.locator('.citizen-public-hero__actions').getByRole('link',{name:'Login'})).toHaveCount(0);
  if(page.viewportSize()!.width<=900) await expect(page.getByRole('button',{name:'Pay — select payment type'})).toBeVisible();
  else await expect(page.locator('.citizen-pay')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(maxWidth);
  await takeEvidence('public-hub-en');
  if (viewport === 'mobile-320' || viewport === 'desktop-1280') await audit();

  await switchToBangla();
  await expect(page.locator('#public-home-title')).toBeVisible();
  await expect(page.locator('#public-how-it-works')).toBeHidden();
  await expect(page.locator('footer').getByText('এখানে সরকারি পেমেন্ট বা চালান ইস্যু হয় না।')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(maxWidth);
  await takeEvidence('public-hub-bn');
  if (viewport === 'mobile-320' || viewport === 'desktop-1280') await audit();

  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button', { name: 'Explore taxpayer workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Payment composition' })).toBeVisible();
  await expect(page.getByRole('region',{name:'Payment records summary'})).toContainText('Recorded income tax');
  await expect(page.getByText(/verified liability and tax credit not connected/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open transaction history' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check tax ledger', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View documents' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Full payment journey' })).toBeVisible();
  if (await page.locator('.citizen-mobile-menu-trigger').isVisible()) {
    await page.getByRole('button',{name:'Open menu'}).click();
    await expect(page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'Notifications'})).toBeVisible();
    await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'Close'}).click();
  } else {
    const rail=page.getByRole('complementary',{name:'Taxpayer desktop navigation'});
    if(await rail.isVisible()) {
      await expect(rail.getByRole('button',{name:'Notifications'})).toBeVisible();
    } else {
      await page.locator('.citizen-header').getByRole('button',{name:'Open menu'}).click();
      await expect(page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'Notifications'})).toBeVisible();
      await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'Close'}).click();
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(maxWidth);
  await takeEvidence('taxpayer-home-en');
  if (viewport === 'mobile-320' || viewport === 'desktop-1280') await audit();

  await switchToBangla();
  await expect(page.getByRole('heading', { name: 'সংক্ষিপ্ত বিবরণ' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'পেমেন্ট রেকর্ডের সারসংক্ষেপ' })).toContainText('নথিভুক্ত আয়কর');
  await expect(page.getByText(/যাচাইকৃত করদায় ও ক্রেডিট সংযুক্ত নয়/)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'পেমেন্টের বিভাজন' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(maxWidth);
  await takeEvidence('taxpayer-home-bn');
  if (viewport === 'mobile-320' || viewport === 'desktop-1280') await audit();
});

test('guest payment remains a bilingual, accessible simulation at mobile and desktop widths', async ({ page }, info) => {
  // This is a disconnected public-UI browser test. The hosted payment-sync
  // contract is verified separately; never depend on external latency here.
  let paymentPosts = 0;
  let paymentReadbacks = 0;
  const disconnected=process.env.VITE_SUPABASE_DISABLED==='true';
  const noRemote=disconnected?await blockDisconnectedFunctions(page):()=>0;
  let savedInput: Record<string, unknown> | null = null;
  // Return the same synthetic SQL source record the client just submitted.
  // Never create hosted payments during UI acceptance.
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/payments/*', async route => {
    if (route.request().method() !== 'GET') return route.continue();
    expect(new URL(route.request().url()).searchParams.get('sessionId')).toBe(savedInput?.sessionId);
    expect(savedInput).not.toBeNull();
    paymentReadbacks++;
    await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({
      success: true, simulationOnly: true, data: {
        id: '10000000-0000-4000-8000-000000000002',
        status: 'SIMULATED_SUCCESS', data: savedInput,
      },
    })});
  });
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/payments', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const payload = route.request().postDataJSON() as {
      origin?: string; service?: string; amountMinor?: number; sessionId?: string;
    };
    expect(payload.origin).toBe(disconnected?'QA_BROWSER':'TAXPAY_UI');
    expect(payload.service).toBe('TAX_WITH_RETURN');
    expect(payload.amountMinor).toBe(1500000);
    expect(payload.sessionId).toMatch(/^[0-9a-f-]{36}$/i);
    savedInput = route.request().postDataJSON() as Record<string, unknown>;
    paymentPosts += 1;
    await route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        success: true, status: 'SIMULATED_SUCCESS',
        id: '10000000-0000-4000-8000-000000000002',
        mirrored: true, simulationOnly: true,
      }),
    });
  });
  await page.goto('/?action=guest');
  await expect(page.getByRole('heading', { name: 'Guest Income Tax Payment' })).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Guest Income Tax Payment' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'My tax liability' })).not.toBeChecked();
  await expect(page.getByLabel('Taxpayer TIN')).toHaveCount(0);
  await page.getByRole('radio', { name: 'My tax liability' }).check();
  await expect(page.getByLabel('Taxpayer TIN')).toBeVisible();
  await expect(page.locator('.citizen-bottom-nav')).toHaveCount(0);
  await expect(page.locator('.citizen-pay')).toHaveCount(0);
  await expect(pageWidth(page)).resolves.toBeLessThanOrEqual(info.project.name === 'mobile-320' ? 322 : info.project.name === 'mobile-375' ? 377 : 1282);

  await page.getByLabel('Taxpayer TIN').fill(disconnected?'111111111111':'123456789012');
  await page.getByLabel('Mobile number for certificate').fill('01712345678');
  await page.getByRole('button', { name: 'Continue to Payment Head' }).click();
  await expect(page.locator('.payment-head-single')).toHaveCount(0);
  await expect(page.locator('.payment-head-single')).toHaveCount(0);
  await expect(page.locator('.payment-form-section').last()).toContainText('Enter the amount from your return');
  await expect(page.locator('.payment-form-summary__rows')).toContainText('Sec. 74 — Tax with Return');
  await expect(page.locator('.payment-form-summary__rows--return-context')).toBeVisible();
  await page.getByRole('radio', { name: /Person other than company/ }).check();

  await page.getByLabel('Payment amount (৳)').fill('0');
  await page.getByRole('button', { name: 'Continue to Review' }).click();
  await expect(page.getByRole('alert')).toContainText('greater than zero');
  await expect(page.getByLabel('Payment amount (৳)')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Payment amount (৳)').fill('15000');
  await page.getByRole('button', { name: 'Continue to Review' }).click();
  await expect(page.getByText('Payment simulation only')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pay online' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pay at a bank branch' })).toBeVisible();

  if (info.project.name === 'mobile-320') {
    const controls = await page.locator('main input:not([type="radio"]):not([type="checkbox"]), main select, main button').evaluateAll(elements =>
      elements.map(element => ({ name: element.getAttribute('aria-label') || element.textContent?.trim() || element.id, height: (element as HTMLElement).getBoundingClientRect().height }))
    );
    expect(controls.filter(control => control.height < 43).map(control => control.name)).toEqual([]);
    const checkboxes = await page.locator('main .payment-review__ack, main .payment-review__fail-toggle').evaluateAll(elements =>
      elements.map(element => ({ label: element.textContent?.trim(), height: element.getBoundingClientRect().height }))
    );
    expect(checkboxes.filter(control => control.height < 44).map(control => control.label)).toEqual([]);
    const axe = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map(({ id, impact, nodes }) => ({ id, impact, count: nodes.length, targets: nodes.flatMap(node => node.target) }))).toEqual([]);
  }

  await page.getByRole('button', { name: 'বাংলা' }).click();
  await expect(page.getByRole('button', { name: 'অনলাইনে পরিশোধ' })).toBeVisible();
  await expect(page.getByText(/অর্থ স্থানান্তর বা সরকারি চালান ইস্যু হয় না/)).toHaveCount(0);
  await page.getByRole('button', { name: 'অনলাইনে পরিশোধ' }).click();
  await page.getByRole('button', { name: 'মোবাইল ব্যাংকিং' }).click();
  await page.getByRole('radio', { name: 'bKash' }).check();
  await page.getByRole('checkbox', { name: /টিআইএন, খাত/ }).check();
  await page.getByRole('button', { name: /১৫,০০০ পরিশোধ করুন/ }).click();
  await expect(page.getByRole('heading', { name: 'পেমেন্ট রেকর্ড সংরক্ষিত' })).toBeVisible({ timeout: 12000 });
  if(disconnected){
    await expect(page.getByText('অফিস সমন্বয় এখনো অপেক্ষমাণ। একই অনুরোধ দিয়ে আবার চেষ্টা করুন।')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'অফিস সমন্বয় আবার চেষ্টা'})).toHaveCount(0);
    expect(paymentPosts).toBe(0);
    expect(paymentReadbacks).toBe(0);
    expect(noRemote()).toBe(0);
    const persisted=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'null'),DISCONNECTED_DEMO_REPOSITORY_KEY) as
      {transactions?:Array<{payer:{kind:string;id:string};status:string;simulationOnly:boolean;totalMinor:number;allocations:Array<{recipient:string|null;amountMinor:number}>}>}|null;
    expect(persisted?.transactions).toHaveLength(1);
    expect(persisted?.transactions?.[0]).toMatchObject({status:'COMPLETED',simulationOnly:true,totalMinor:1500000});
    expect(persisted?.transactions?.[0]?.allocations.reduce((sum,line)=>sum+line.amountMinor,0)).toBe(1500000);
    expect(persisted?.transactions?.[0]?.allocations.some(line=>line.recipient==='user1')).toBe(true);
  }else{
    expect(paymentPosts).toBe(1);
    expect(paymentReadbacks).toBe(1);
  }
  await page.getByRole('button', { name: 'পেমেন্ট সনদ' }).click();
  await expect(page.getByTestId('universal-certificate-header').getByRole('heading', { name: 'পেমেন্ট সনদ' })).toBeVisible();
  await expectResponsiveReceipt(page, info.project.name);
  await expect(page.getByText('ট্রেজারি স্ক্রল ইস্যু হয়নি')).toBeVisible();
  await expect(page.getByText('সরকারি অর্থ স্থানান্তর হয়নি।')).toHaveCount(0);

  // The new receipt opens in an animated modal. Run the contrast audit after
  // the overlay and dialog finish their entrance animation, not mid-opacity.
  // Keep the full axe audit; do not suppress or whitelist color-contrast errors.
  const receiptOverlay = page.locator('.taxpay-modal__overlay:has(.receipt-view__paper)');
  await expect(receiptOverlay).toBeVisible();
  await receiptOverlay.evaluate(async overlay => {
    const dialog = overlay.querySelector('.taxpay-modal');
    const animations = [overlay, dialog].flatMap(node => node ? node.getAnimations({ subtree: false }) : []);
    await Promise.all(animations.map(animation => animation.finished.catch(() => undefined)));
  });

  if (info.project.name === 'mobile-320') {
    const axe = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map(({ id, impact, nodes }) => ({ id, impact, count: nodes.length, targets: nodes.flatMap(node => node.target) }))).toEqual([]);
  }

  if (info.project.name === 'mobile-320') {
    expect(await pageWidth(page)).toBeLessThanOrEqual(322);
    await page.screenshot({ path: 'docs/acceptance-evidence/2026-10-12/guest-payment-bn-mobile-320.png' });
    await page.getByTestId('payment-certificate-mobile-lines').screenshot({ path: 'docs/acceptance-evidence/2026-10-12/guest-receipt-lines-bn-mobile-320.png' });
  }
  if (info.project.name === 'desktop-1280') {
    await page.screenshot({ path: 'docs/acceptance-evidence/2026-10-12/guest-payment-bn-desktop-1280.png' });
    await page.getByTestId('payment-certificate-allocation-table').screenshot({ path: 'docs/acceptance-evidence/2026-10-12/guest-receipt-lines-bn-desktop-1280.png' });
  }

  // A receipt modal blocks the page-level language control until it is closed.
  await page.getByRole('dialog', { name: 'সহজকর পেমেন্ট সনদ' }).getByRole('button', { name: 'বন্ধ করুন' }).click();
  await page.getByRole('button', { name: 'EN' }).click();
  await page.getByRole('button', { name:'Payment certificate' }).click();
  await expect(page.getByRole('dialog', { name: 'Sohojkor payment certificate' })).toBeVisible();
  await expect(page.getByText('No Treasury scroll issued')).toBeVisible();
});

test('taxpayer Pay Tax modal preserves amounts through review and simulated receipt', async ({ page }, info) => {
  // Keep this UI regression independent of the hosted database and verify the
  // exact simulated request rather than creating a hosted QA payment.
  let paymentPosts = 0;
  let paymentReadbacks = 0;
  const disconnected=process.env.VITE_SUPABASE_DISABLED==='true';
  const noRemote=disconnected?await blockDisconnectedFunctions(page):()=>0;
  let savedInput: Record<string, unknown> | null = null;
  // Return the same synthetic SQL source record the client just submitted.
  // Never create hosted payments during UI acceptance.
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/payments/*', async route => {
    if (route.request().method() !== 'GET') return route.continue();
    expect(new URL(route.request().url()).searchParams.get('sessionId')).toBe(savedInput?.sessionId);
    expect(savedInput).not.toBeNull();
    paymentReadbacks++;
    await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({
      success: true, simulationOnly: true, data: {
        id: '10000000-0000-4000-8000-000000000002',
        status: 'SIMULATED_SUCCESS', data: savedInput,
      },
    })});
  });
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/payments', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const payload = route.request().postDataJSON() as { origin?: string; service?: string; amountMinor?: number; sessionId?: string };
    expect(payload.origin).toBe(disconnected?'QA_BROWSER':'TAXPAY_UI');
    expect(payload.service).toBe('TAX_WITH_RETURN');
    expect(payload.amountMinor).toBe(2500000);
    expect(payload.sessionId).toMatch(/^[0-9a-f-]{36}$/i);
    savedInput = route.request().postDataJSON() as Record<string, unknown>;
    paymentPosts += 1;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      success: true, status: 'SIMULATED_SUCCESS', id: '10000000-0000-4000-8000-000000000002',
      mirrored: true, simulationOnly: true,
    }) });
  });
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button', { name: 'Explore taxpayer workspace' }).click();
  await openTaxpayerPayTax(page);
  const services = page.getByRole('dialog', { name: 'Pay Tax' });
  await enterTaxPayService(services, 'TAX_WITH_RETURN');
  // The service and relationship appear once in the compact workflow summary.
  await expect(services.locator('.payment-form-payer-confirmation')).toHaveCount(0);
  await expect(services.locator('.taxpay-modal__subtitle')).toContainText('My Tax Liability');
  // The approved compact payment shell exposes a 10px progressbar, not the obsolete numbered track.
  const progress = services.getByRole('progressbar', { name: 'Payment progress' });
  await expect(progress).toHaveAttribute('aria-valuenow', '1');
  await expect(progress).toHaveAttribute('aria-valuemax', '4');
  const progressHeight = await progress.evaluate(element => element.getBoundingClientRect().height);
  expect(progressHeight).toBe(10);
  // The fill uses a 180ms CSS transition. Assert its settled width, not a
  // transient animation frame immediately after the progress value changes.
  await expect.poll(async () => {
    const fillWidth = await progress.locator('.taxpay-modal__progress-fill')
      .evaluate(element => element.getBoundingClientRect().width);
    const trackWidth = await progress.evaluate(element => element.getBoundingClientRect().width);
    return Math.abs(fillWidth / trackWidth - 0.25);
  }, { message: 'payment progress fill settles at one quarter of the track' })
    .toBeLessThan(0.02);
  await expect(services.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  const stepTextSize = await services.locator('.taxpay-modal__step-count')
    .evaluate(el => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(stepTextSize).toBeGreaterThanOrEqual(14);
  const visibleContextTextSize = await services.locator('.taxpay-modal__subtitle')
    .evaluate(el => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(visibleContextTextSize).toBeGreaterThanOrEqual(14);
  await expect(services.locator('.payment-form-section')).toHaveCount(1);
  await expect(page).toHaveURL(/action=taxpayer_home/);
  // The original taxpayer dashboard remains mounted behind the modal.
  await expect(services).toBeVisible();
  await expect(services.getByRole('radio', { name: 'My tax liability' })).toHaveCount(0);
  await services.locator('#guest-tin').fill(disconnected?'111111111111':'123456789012');
  if(disconnected){
    const taxpayerLookup=services.locator('.payment-identity__tin');
    await taxpayerLookup.getByRole('button',{name:'Search',exact:true}).click();
    await expect(taxpayerLookup.locator('.taxpayer-tin-lookup__result-card')).toBeVisible();
  }
  await services.locator('#guest-phone').fill('01712345678');
  await services.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  // On mobile the full calculation is intentionally collapsed in the sticky
  // footer. Expand it before testing the same legal-context and font details.
  const mobileCalculation = services.getByTestId('mobile-payment-calculation');
  if (await mobileCalculation.count()) {
    await expect(mobileCalculation).not.toHaveAttribute('open', '');
    await mobileCalculation.getByTestId('mobile-payment-calculation-toggle').click();
    await expect(mobileCalculation).toHaveAttribute('open', '');
  }
  await expect(services.getByRole('heading', { name: 'Payment calculation' })).toBeVisible();
  await expect(services.locator('.payment-head-single')).toHaveCount(0);
  await expect(services.locator('.payment-form-section').last()).toContainText('Enter the amount from your return');
  await expect(services.locator('.payment-form-summary__rows')).toContainText('Sec. 74 — Tax with Return');
  await expect(services.locator('.payment-form-summary__rows--return-context')).toBeVisible();
  await expect(services.locator('.payment-form-summary__rows [data-payment-service]')).toHaveCount(0);
  await expect(services.locator('.taxpay-modal__subtitle')).toContainText('Tax with Return');
  await expect(services.locator('.tax-service-choice')).toHaveAttribute('data-payment-service', 'TAX_WITH_RETURN');
  const summaryDetails = await services.locator('.payment-form-summary__rows dt, .payment-form-summary__rows dd')
    .evaluateAll(nodes => nodes.filter(el => el.getClientRects().length > 0)
      .map(el => Number.parseFloat(getComputedStyle(el).fontSize)));
  expect(summaryDetails.length).toBeGreaterThan(0);
  expect(Math.min(...summaryDetails), 'payment terms and values are 16px body text').toBe(16);
  await expect(services.locator('.payment-form-summary__eyebrow').first()).toHaveCSS('font-size', '12px');
  const visibleSmallUtilities = await services.locator('.payment-flow-embedded .text-xs, .payment-flow-embedded [class~="text-[10px]"], .payment-flow-embedded [class~="text-[11px]"]')
    .evaluateAll(elements => elements.filter(el => el.getClientRects().length > 0)
      .map(el => Number.parseFloat(getComputedStyle(el).fontSize)));
  if (visibleSmallUtilities.length > 0) expect(Math.min(...visibleSmallUtilities)).toBeGreaterThanOrEqual(14);
  await services.getByRole('radio', { name: /Person other than company/ }).check();
  await services.locator('#guest-tax-amount').fill('0');
  await services.getByRole('button', { name: 'Continue to payment channel' }).click();
  await expect(services.getByRole('alert')).toContainText('greater than zero');
  await services.locator('#guest-tax-amount').fill('25000');
  await services.getByRole('button', { name: 'Continue to payment channel' }).click();
  await expect(services.locator('.taxpay-modal__step-count')).toHaveText('3/4 Steps');
  await expect(services.getByText('No money is transferred and no official challan is issued.')).toHaveCount(0);
  await services.getByRole('button', { name: 'Pay online' }).click();
  await services.getByRole('button', { name: 'Mobile banking' }).click();
  await services.getByRole('radio', { name: 'Nagad' }).check();
  await services.getByRole('checkbox', { name: /I confirm the TIN/ }).check();
  await services.getByRole('button', { name: /Pay ৳ 25,000/ }).click();
  await expect(services.getByRole('heading', { name: 'Payment record saved' })).toBeVisible({ timeout: 12000 });
  if(disconnected){
    expect(paymentPosts).toBe(0);
    expect(paymentReadbacks).toBe(0);
    expect(noRemote()).toBe(0);
    const persisted=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'null'),DISCONNECTED_DEMO_REPOSITORY_KEY) as
      {transactions?:Array<{payer:{kind:string;id:string};status:string;simulationOnly:boolean;totalMinor:number;allocations:Array<{recipient:string|null;amountMinor:number}>}>}|null;
    expect(persisted?.transactions).toHaveLength(1);
    expect(persisted?.transactions?.[0]).toMatchObject({status:'COMPLETED',simulationOnly:true,totalMinor:2500000});
    expect(persisted?.transactions?.[0]?.allocations.reduce((sum,line)=>sum+line.amountMinor,0)).toBe(2500000);
    expect(persisted?.transactions?.[0]?.allocations.some(line=>line.recipient==='user1')).toBe(true);
  }else{
    expect(paymentPosts).toBe(1);
    expect(paymentReadbacks).toBe(1);
  }
  await services.getByRole('button', { name:'Payment certificate' }).click();
  await expect(services.getByTestId('universal-certificate-header').getByRole('heading', { name:/^(?:Sample payment certificate|Payment certificate)$/ })).toBeVisible();
  await expectResponsiveReceipt(page, info.project.name, 'en', true);

  if (info.project.name === 'mobile-320') {
    expect(await pageWidth(page)).toBeLessThanOrEqual(322);
    await page.screenshot({ path: 'docs/acceptance-evidence/2026-10-12/taxpayer-wizard-bn-mobile-320.png' });
  }
  if (info.project.name === 'desktop-1280') {
    await page.screenshot({ path: 'docs/acceptance-evidence/2026-10-12/taxpayer-wizard-bn-desktop-1280.png' });
  }
  await expect(services.getByTestId('universal-certificate-header').getByRole('heading', { name:/^(?:Sample payment certificate|Payment certificate)$/ })).toBeVisible();
});

test('Travel Tax follows approved Land/Water, multi-passenger bilingual preview and one receipt', async ({ page }, info) => {
  await page.goto('/?action=travel');
  await expect(page.getByRole('heading', { name: 'Travel tax' })).toBeVisible();
  await expect(page.locator('#travel-tax-route-results')).toHaveCount(0);
  await fillForeignPassenger(page, { name: 'SAMPLE PASSENGER', passport: 'SAMPLE123' });
  await fillTravelDetails(page);
  await expect(page.locator('#travel-tax-route-0')).toBeChecked();
  await page.getByRole('button', { name: 'বাংলা' }).click();
  await expect(page.getByRole('heading', { name: 'ভ্রমণ কর' })).toBeVisible();
  await expect(page.locator('.travel-flow__age-breakdown')).toContainText('SAMPLE PASSENGER');
  await page.getByRole('button', { name: 'পেমেন্ট পর্যালোচনায় যান' }).click();
  await page.locator('#travel-mobile').fill('01712345678');
  await expect(page.locator('.travel-flow__passenger-table tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'পেমেন্ট করুন' }).click();
  await expect(page.getByTestId('travel-payment-channel-screen')).toBeVisible();
  await page.getByRole('button', { name: 'অনলাইনে পরিশোধ' }).click();
  await page.getByRole('button', { name: 'মোবাইল ব্যাংকিং' }).click();
  await page.getByRole('radio', { name: 'Nagad' }).check();
  await page.locator('.payment-review__ack input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'নমুনা পেমেন্ট নিশ্চিত করুন' }).click();
  await expect(page.locator('.receipt-view__paper')).toBeVisible();
  await expect(page.getByTestId('payment-certificate-document')).toBeVisible();
  await expect(page.getByTestId('payment-certificate-document').locator('tbody tr')).toHaveCount(1);
  await expect(page.getByTestId('universal-certificate-header').getByRole('heading', { name: /^(নমুনা )?পেমেন্ট সনদ$/, exact: true })).toBeInViewport();
  await expect(page.getByTestId('payment-certificate-document')).toBeVisible();
  await expect(page.getByText('সরকারি কর-ক্রেডিট সনদ বা ব্যাংক/ট্রেজারি নিষ্পত্তির প্রমাণ নয়।')).toBeVisible();
  if (info.project.name === 'mobile-320') expect(await pageWidth(page)).toBeLessThanOrEqual(322);
});

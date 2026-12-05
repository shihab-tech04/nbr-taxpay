import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const transactionId = '9a5ec4cb-8d85-4a7d-903c-2cfacbafe160';
const allocationRecord = {
  id: transactionId,
  service: 'OTHER_TAX_PAYMENT',
  status: 'SIMULATED_SUCCESS',
  amountMinor: 13000,
  createdAt: '2026-10-18T08:00:00.000Z',
  details: {
    payerName: 'Sample payer',
    payerTin: '2222222222222',
    taxpayerTin: '2222222222222',
    payerMode: 'OTHER',
    assessmentYear: '2026-27',
    receiptReference: 'ACS-2026-00130',
    paymentMethod: 'BKASH',
    taxZone: 'Taxes Zone 2',
    taxCircle: 'Circle 2',
    lines: [
      { beneficiary: 'user8', taxpayerTin: '1111111111111', category: 'TAX_WITH_RETURN', assessmentYear: '2026-27', amountMinor: 12345 },
      { beneficiary: 'user9', taxpayerTin: '9999999999999', category: 'PENALTY', assessmentYear: '2026-27', amountMinor: 655 }
    ]
  }
};

test.beforeEach(async ({ page }) => {
  await page.route('**/functions/v1/demo-story1-taxpay/payments/*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body:JSON.stringify({success:true,simulationOnly:true,data:{id:allocationRecord.id,status:allocationRecord.status,createdAt:allocationRecord.createdAt,data:{origin:'TAXPAY_UI',service:allocationRecord.service,amountMinor:allocationRecord.amountMinor,details:allocationRecord.details}}})
  }));
});

test('synced certificate displays every taxpayer allocation across responsive layouts', async ({ page }) => {
  await page.goto('/?action=payment_details&transactionId=' + transactionId);
  const certificate = page.getByTestId('payment-certificate-document');
  await expect(certificate).toBeVisible();
  await expect(certificate.getByRole('heading', { name: 'Payment Certificate' })).toBeVisible();
  await expect(page.getByTestId('payment-certificate-reference')).toContainText('SK-PC-' + transactionId);
  await expect(certificate).toContainText('Sample payer');
  await expect(certificate).toContainText('1111111111111');
  await expect(certificate).toContainText('9999999999999');
  await expect(certificate).toContainText('Tax with Return');
  await expect(certificate).toContainText('Penalty & Simple Interest');
  await expect(certificate).toContainText('2026-27');
  await expect(certificate).toContainText('৳ 123.45');
  await expect(certificate).toContainText('৳ 6.55');
  await expect(page.getByTestId('payment-certificate-total')).toHaveText('৳ 130');

  if ((page.viewportSize()?.width ?? 0) <= 650) {
    const cards = page.getByTestId('payment-certificate-mobile-lines');
    await expect(cards).toBeVisible();
    await expect(cards.getByTestId('payment-certificate-line-card')).toHaveCount(2);
    await expect(page.getByTestId('payment-certificate-allocation-table-wrap')).toBeHidden();
  } else {
    const table = page.getByTestId('payment-certificate-allocation-table');
    await expect(table).toBeVisible();
    await expect(table.getByTestId('payment-certificate-line-row')).toHaveCount(2);
    await expect(page.getByTestId('payment-certificate-mobile-lines')).toBeHidden();
  }
});

test('certificate content and download remain Bengali and produce PDF bytes', async ({ page }) => {
  await page.goto('/?action=payment_details&transactionId=' + transactionId + '&lang=bn');
  const paper = page.locator('.receipt-view__paper');
  const certificate = page.getByTestId('payment-certificate-document');
  await expect(paper).toBeVisible();
  await expect(paper).toHaveAttribute('lang', 'bn');
  await expect(certificate.getByRole('heading', { name: 'পেমেন্ট সনদ' })).toBeVisible();
  await expect(certificate).toContainText('প্রাপক ও পেমেন্ট বরাদ্দ');
  await expect(certificate).toContainText('user8');
  await expect(certificate).toContainText('user9');
  await expect(certificate).toContainText('রিটার্নের সাথে কর');
  await expect(certificate).toContainText('জরিমানা ও সরল সুদ');
  await expect(certificate).toContainText('৳ ১২৩.৪৫');
  await expect(certificate).toContainText('৳ ৬.৫৫');
  if ((page.viewportSize()?.width ?? 0) <= 650) {
    await expect(page.getByTestId('payment-certificate-mobile-lines').getByTestId('payment-certificate-line-card')).toHaveCount(2);
  } else {
    await expect(page.getByTestId('payment-certificate-allocation-table').getByTestId('payment-certificate-line-row')).toHaveCount(2);
  }

  const download = page.waitForEvent('download', { timeout: 20000 });
  await page.getByRole('button', { name: 'ডাউনলোড', exact: true }).click();
  const result = await download;
  expect(result.suggestedFilename()).toBe('Payment-certificate-' + transactionId + '.pdf');
  const path = await result.path();
  expect(path).toBeTruthy();
  const bytes = await readFile(path!);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.toString('latin1')).toContain('/Subtype /Image');
  expect(bytes.toString('latin1')).toContain('Sohojkor Payment Certificate ' + transactionId);
});

test('certificate retains every beneficiary head and year in its reconciled total', async ({ page }) => {
  const record = { ...allocationRecord, amountMinor: 16000, details: {
    ...allocationRecord.details, lines: [
      { beneficiary: 'user8', taxpayerTin: '1111111111111', category: 'PENALTY', assessmentYear: '2026-27', amountMinor: 12345 },
      { beneficiary: 'user9', taxpayerTin: '9999999999999', category: 'PENALTY', assessmentYear: '2026-27', amountMinor: 655 },
      { beneficiary: 'user8', taxpayerTin: '1111111111111', category: 'ADVANCE_TAX', assessmentYear: '2025-26', amountMinor: 3000 }
    ]
  }};
  await page.route('**/functions/v1/demo-story1-taxpay/payments/*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body:JSON.stringify({success:true,simulationOnly:true,data:{id:record.id,status:record.status,createdAt:record.createdAt,data:{origin:'TAXPAY_UI',service:record.service,amountMinor:record.amountMinor,details:record.details}}})
  }));
  await page.goto('/?action=payment_details&transactionId=' + transactionId);
  const certificate = page.getByTestId('payment-certificate-document');
  await expect(certificate).toContainText('1111111111111');
  await expect(certificate).toContainText('9999999999999');
  await expect(certificate).toContainText('Penalty & Simple Interest');
  await expect(certificate).toContainText('Advance Tax');
  await expect(certificate).toContainText('2025-26');
  await expect(page.getByTestId('payment-certificate-total')).toHaveText('৳ 160');
  if ((page.viewportSize()?.width ?? 0) <= 650) {
    await expect(page.getByTestId('payment-certificate-mobile-lines').getByTestId('payment-certificate-line-card')).toHaveCount(3);
  } else {
    const table = page.getByTestId('payment-certificate-allocation-table');
    await expect(table.getByTestId('payment-certificate-line-row')).toHaveCount(3);
    await expect(table.locator('tbody tr').nth(1).locator('td').last()).toHaveCSS('text-align', 'right');
  }
});


const accountCertificateBackend = 'https://taxpay-certificate-fixture.invalid';
const accountCertificateOwner = '00000000-0000-4000-8000-000000000111';
const accountCertificateOther = '00000000-0000-4000-8000-000000000222';
const accountCertificateId = '11111111-2222-4333-8444-555555555555';
const accountCertificateDate = '2026-10-18T08:00:00.000Z';
const accountCertificateLine = {
  headId: 120, economicCode: '120', headNameEn: 'Penalty & Simple Interest',
  headNameBn: 'জরিমানা ও সরল সুদ', taxAmount: 0, penaltyAmount: 130,
  surchargeAmount: 0, interestAmount: 0, totalAmount: 130
};
const accountCertificateAllocation = {
  allocationId: 'ws1-certificate-allocation-1', taxpayerTin: '1111111111111',
  taxpayerName: 'Nusrat Jahan', assessmentYear: '2026-27', amountMinor: 13000, headId: 120
};
const accountCertificateSnapshot = {
  id: 'receipt-' + accountCertificateId, challanNo: 'ACS-2026-00130',
  tokenNumber: 'TOKEN-' + accountCertificateId, paymentCategory: 'PENALTY',
  assessmentYear: '2026-27', payerName: 'Sample payer', payerTin: '2222222222222',
  taxpayerTin: '1111111111111', receiptMobile: '01712345678',
  isRepresentativePayment: true, taxZone: 'Taxes Zone 2', taxCircle: 'Circle 2',
  isWithholding: false, items: [accountCertificateLine], totalAmount: 130,
  paymentMethod: 'BKASH', gatewayTransactionId: 'gateway-' + accountCertificateId,
  treasuryStatus: 'GATEWAY_SUCCESS', taxCreditStatus: 'PENDING_RECONCILIATION',
  createdAt: accountCertificateDate, completedAt: accountCertificateDate,
  allocationItems: [{
    allocationId: accountCertificateAllocation.allocationId,
    taxpayerTin: accountCertificateAllocation.taxpayerTin,
    taxpayerName: accountCertificateAllocation.taxpayerName,
    paymentServiceEn: accountCertificateLine.headNameEn,
    paymentServiceBn: accountCertificateLine.headNameBn,
    assessmentYear: accountCertificateAllocation.assessmentYear,
    amountMinor: accountCertificateAllocation.amountMinor,
    economicCode: accountCertificateLine.economicCode
  }]
};
const accountCertificatePayment = {
  id: accountCertificateId, service: 'PENALTY', status: 'SIMULATED_SUCCESS',
  amountMinor: 13000, createdAt: accountCertificateDate,
  details: {
    allocationContractVersion: 3, payerMode: 'OTHER', payerName: 'Sample payer',
    payerTin: '2222222222222', taxpayerTin: '1111111111111',
    assessmentYear: '2026-27', paymentMethod: 'BKASH',
    receiptReference: 'ACS-2026-00130', lines: [accountCertificateLine],
    allocations: [accountCertificateAllocation], receiptSnapshot: accountCertificateSnapshot
  }
};

/** No hosted SQL/Auth is contacted: every signed-in API request is intercepted at .invalid. */
async function installCertificateAccountFixture(
  page: Page,
  userId: string,
  initiallyUnavailable = false
): Promise<{ enableLedger: () => void; ledgerRequests: Array<Record<string, unknown>> }> {
  const accessToken = 'fixture-access-' + userId;
  let ledgerAvailable = !initiallyUnavailable;
  const ledgerRequests: Array<Record<string, unknown>> = [];
  await page.addInitScript(({ authHost, actor, token }) => {
    const user = {
      id: actor, aud: 'authenticated', role: 'authenticated',
      email: actor + '@example.invalid',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: {}, created_at: '2026-11-13T00:00:00.000Z'
    };
    const session = {
      access_token: token, token_type: 'bearer', expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: 'fixture-refresh-' + actor, user
    };
    try {
      localStorage.setItem('sb-' + authHost + '-auth-token', JSON.stringify(session));
    } catch {
      // The script runs on about:blank before navigation; it runs again on the app origin.
    }
  }, { authHost: new URL(accountCertificateBackend).hostname.split('.')[0], actor: userId, token: accessToken });
  await page.addInitScript(() => {
    type PrintFixture = { __taxpayFixturePrintCalls: number; __taxpayCertificatePrintPages: Array<{width:number;height:number;loaded:boolean}> };
    const target = window as unknown as PrintFixture;
    const root = window.top as unknown as PrintFixture;
    if (window === window.top) {
      target.__taxpayFixturePrintCalls = 0;
      target.__taxpayCertificatePrintPages = [];
    }
    Object.defineProperty(window, 'print', {
      configurable: true,
      value: () => {
        if (window === window.top) {
          target.__taxpayFixturePrintCalls += 1;
          return;
        }
        // A certificate prints its isolated A4 image pages, never the application.
        root.__taxpayCertificatePrintPages = Array.from(document.images).map(img=>({
          width:img.naturalWidth,height:img.naturalHeight,loaded:img.complete&&img.naturalWidth>0
        }));
        window.dispatchEvent(new Event('afterprint'));
      }
    });
  });
  await page.route(accountCertificateBackend + '/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const origin = request.headers().origin || 'http://127.0.0.1:4173';
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'apikey, authorization, content-type, x-client-info, prefer, accept-profile, content-profile',
      'content-type': 'application/json'
    };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers, body: '' });
      return;
    }
    expect(request.headers().authorization).toBe('Bearer ' + accessToken);
    if (url.pathname === '/rest/v1/taxpay_site_logo' ||
        url.pathname === '/rest/v1/taxpay_site_banners') {
      expect(request.method()).toBe('GET');
      await route.fulfill({ status: 200, headers, body: '[]' });
      return;
    }
    if (url.pathname === '/auth/v1/user') {
      await route.fulfill({
        status: 200, headers,
        body: JSON.stringify({
          id: userId, aud: 'authenticated', role: 'authenticated',
          email: userId + '@example.invalid',
          app_metadata: { provider: 'email', providers: ['email'] },
          user_metadata: {}, created_at: '2026-11-13T00:00:00.000Z'
        })
      });
      return;
    }
    if (url.pathname === '/rest/v1/rpc/taxpay_claim_story1_session' ||
        url.pathname === '/rest/v1/rpc/taxpay_claim_walkin_payer_payments') {
      // The SQL contract acknowledges a successful idempotent claim with
      // a non-negative integer. Zero means no new owner link was created;
      // the subsequent owner-scoped read must still prove all record data.
      expect(request.method()).toBe('POST');
      const body=request.postDataJSON() as Record<string,unknown>;
      if(url.pathname.endsWith('taxpay_claim_story1_session')){
        expect(Object.keys(body)).toEqual(['p_session_id']);
        expect(typeof body.p_session_id).toBe('string');
      }else expect(body).toEqual({});
      await route.fulfill({ status: 200, headers, body: '0' });
      return;
    }
    if (url.pathname === '/rest/v1/rpc/taxpay_my_story1_payment_by_reference') {
      const body=request.postDataJSON() as Record<string,unknown>;
      expect(Object.keys(body).sort()).toEqual(['p_receipt_mobile','p_reference']);
      expect(body.p_reference).toBe('ACS-2026-00130');
      expect(body.p_receipt_mobile===null||body.p_receipt_mobile==='01700000000').toBe(true);
      ledgerRequests.push(body);
      if(!ledgerAvailable){
        await route.fulfill({status:503,headers,body:JSON.stringify({
          code:'PGRST504',message:'temporary fixture outage'})});
        return;
      }
      const eligible=userId===accountCertificateOwner&&
        (body.p_receipt_mobile===null||body.p_receipt_mobile==='01712345678');
      await route.fulfill({status:200,headers,
        body:JSON.stringify(eligible?accountCertificatePayment:null)});
      return;
    }
    if (url.pathname === '/rest/v1/rpc/taxpay_my_story1_payments') {
      const body = request.postDataJSON() as Record<string, unknown>;
      expect(body).toEqual({ p_page: 1, p_per_page: 100 });
      expect(JSON.stringify(body)).not.toContain('1111111111111');
      ledgerRequests.push(body);
      if (!ledgerAvailable) {
        await route.fulfill({ status: 503, headers, body: JSON.stringify({ message: 'temporary fixture outage' }) });
        return;
      }
      const items = userId === accountCertificateOwner ? [accountCertificatePayment] : [];
      await route.fulfill({
        status: 200, headers,
        body: JSON.stringify({ items, total: items.length, page: 1 })
      });
      return;
    }
    if (url.pathname === '/rest/v1/taxpay_account_activity') {
      // The correction-route transition records only fixture account navigation.
      // No live account activity or financial backend is contacted.
      expect(request.method()).toBe('POST');
      await route.fulfill({status:201,headers,body:'[]'});
      return;
    }
    throw new Error('Unexpected .invalid payment endpoint request: ' + request.method() + ' ' + url.pathname);
  });
  return { enableLedger: () => { ledgerAvailable = true; }, ledgerRequests };
}

for (const [language, project] of [['en', 'desktop-1280'], ['bn', 'mobile-320']] as const) {
  test('F-168 / US-169 signed-in certificate register opens the single Payment Certificate (' + language + ')', async ({ page }, info) => {
    test.skip(info.project.name !== project, 'Run the English desktop and Bengali phone representatives.');
    const fixture = await installCertificateAccountFixture(page, accountCertificateOwner);
    await page.goto('/?action=certificates' + (language === 'bn' ? '&lang=bn' : ''));
    const pageHeading = language === 'bn' ? 'কর ক্রেডিট সনদপত্র' : 'Tax credit certificates';
    const receiptAction = language === 'bn' ? 'রসিদ দেখুন' : 'View receipt';
    const certificateAction = language === 'bn' ? 'পেমেন্ট সনদ দেখুন' : 'View payment certificate';
    const downloadAction = language === 'bn' ? 'ডাউনলোড' : 'Download';
    const register = page.getByTestId('account-certificate-record-register');
    const visibleRecords = page.getByTestId(language === 'bn'
      ? 'account-certificate-payment-cards' : 'account-certificate-payment-table');
    await expect(page.getByRole('heading', { name: pageHeading, exact: true })).toBeVisible();
    await expect(page.getByTestId('issued-tax-credit-certificates'))
      .toContainText(language === 'bn' ? 'ইস্যুকারী কর্তৃপক্ষের যাচাইকৃত কর ক্রেডিট সনদপত্র নেই' :
        'No issuer-verified tax credit certificates are available');
    await expect(visibleRecords).toBeVisible();
    await expect(visibleRecords.getByText(accountCertificateId)).toBeVisible();
    await expect(register).toContainText('Nusrat Jahan');
    await expect(register).toContainText('2026-27');
    await expect(register).toContainText('৳');
    await expect(visibleRecords.getByRole('button', { name: receiptAction, exact: true })).toHaveCount(0);
    await expect(visibleRecords.getByRole('button', { name: certificateAction, exact: true })).toHaveCount(0);
    const row=visibleRecords.locator(language==='bn'?':scope > li':'tbody tr').filter({hasText:accountCertificateId});
    await expect(row).toHaveCount(1);
    await expect(row).toHaveAttribute('tabindex','0');
    await expect(row.locator('button')).toHaveCount(0);
    await row.click();
    const paper = page.locator('.receipt-view__paper');
    await expect(paper).toBeVisible();
    await expect(paper).toContainText('Nusrat Jahan');
    await expect(paper).toContainText('1111111111111');
    await expect(paper).toContainText('ACS-2026-00130');

    const receiptActions = page.locator('.receipt-view__actions--transaction');
    await expect(receiptActions).toBeVisible();
    await expect(receiptActions.getByRole('button')).toHaveCount(4);
    await expect(receiptActions.getByRole('button', { name: downloadAction, exact: true })).toBeVisible();
    await expect(receiptActions.getByRole('button', {
      name: language === 'bn' ? 'আবার পরিশোধ' : 'Pay again', exact: true
    })).toBeVisible();
    await expect(receiptActions.getByRole('button', {
      name: language === 'bn' ? 'সংশোধনের আবেদন' : 'Apply for correction', exact: true
    })).toBeVisible();
    await expect(page.getByRole('button',{name:receiptAction,exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:language==='bn'?'রসিদ প্রিন্ট':'Print receipt',exact:true})).toHaveCount(0);
    await expect(receiptActions.getByRole('button',{name:language==='bn'?'সনদ প্রিন্ট':'Print certificate',exact:true})).toBeVisible();
    const certificate = page.getByTestId('payment-certificate-document');
    await expect(certificate).toBeVisible();
    await expect(certificate.getByTestId('certificate-simulation-disclaimer')).toHaveCount(0);
    await expect(certificate.getByTestId('certificate-record-type')).toBeVisible();
    const metadata=certificate.locator('.payment-certificate-document__metadata');
    const geometry=await metadata.evaluate(el=>{
      const group=el.firstElementChild as HTMLElement;
      const row=group.querySelector('.receipt-view__detail')!;
      const label=row.querySelector('span')!.getBoundingClientRect();
      const value=row.querySelector('strong')!.getBoundingClientRect();
      return {width:el.getBoundingClientRect().width,group:group.getBoundingClientRect().width,
        labelRight:label.right,valueLeft:value.left,labelTop:label.top,valueTop:value.top};
    });
    expect(geometry.group).toBeGreaterThanOrEqual(geometry.width-2);
    expect(geometry.valueLeft).toBeGreaterThanOrEqual(geometry.labelRight-1);
    expect(Math.abs(geometry.labelTop-geometry.valueTop)).toBeLessThan(5);
    expect(await receiptActions.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    await expect(certificate.getByRole('heading', {
      name: language === 'bn' ? 'পেমেন্ট সনদ' : 'Payment certificate'
    })).toBeVisible();
    await expect(page.getByTestId('payment-certificate-reference')).toContainText('SK-PC-' + accountCertificateId);
    await expect(certificate).toContainText('Nusrat Jahan');
    await expect(certificate).toContainText('1111111111111');
    await expect(certificate).toContainText(language === 'bn' ? 'জরিমানা ও সরল সুদ' : 'Penalty & Simple Interest');
    await expect(certificate).toContainText('2026-27');
    await expect(page.getByTestId('payment-certificate-total')).toContainText(language === 'bn' ? '১৩০' : '130');
    await expect(certificate).not.toContainText('SIMULATED_SUCCESS');
    await expect(certificate).not.toContainText('PENDING_RECONCILIATION');

    const certificateDownload = page.waitForEvent('download', { timeout: 20000 });
    await page.getByRole('button', { name: downloadAction, exact: true }).click();
    const certificateFile = await certificateDownload;
    expect(certificateFile.suggestedFilename()).toBe('Payment-certificate-' + accountCertificateId + '.pdf');
    const certificatePath = await certificateFile.path();
    expect(certificatePath).toBeTruthy();
    const certificateBytes = await readFile(certificatePath!);
    expect(certificateBytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(certificateBytes.toString('latin1')).toContain('Sohojkor Payment Certificate ' + accountCertificateId);

    await page.getByRole('button', {
      name: language === 'bn' ? 'সনদ প্রিন্ট' : 'Print certificate', exact: true
    }).click();
    await expect.poll(()=>page.evaluate(()=>(window as unknown as {
      __taxpayCertificatePrintPages:Array<{width:number;height:number;loaded:boolean}>
    }).__taxpayCertificatePrintPages.length)).toBeGreaterThan(0);
    const printed=await page.evaluate(()=>(window as unknown as {
      __taxpayCertificatePrintPages:Array<{width:number;height:number;loaded:boolean}>
    }).__taxpayCertificatePrintPages);
    for(const printedPage of printed){
      expect(printedPage.loaded).toBe(true);
      expect(printedPage.width).toBeGreaterThan(0);
      expect(printedPage.height/printedPage.width).toBeLessThanOrEqual(273/186);
    }
    expect(await page.evaluate(() => (window as unknown as { __taxpayFixturePrintCalls: number }).__taxpayFixturePrintCalls))
      .toBe(0);
    await expect(page.locator('iframe[title="Payment certificate print"]')).toHaveCount(0);
    expect(fixture.ledgerRequests.length).toBeGreaterThan(0);
  });
}

test('F-168 / US-169 opens the reconciled payment certificate directly from recorded payments', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Representative direct-document path.');
  await installCertificateAccountFixture(page, accountCertificateOwner);
  await page.goto('/?action=certificates');
  const register = page.getByTestId('account-certificate-record-register');
  const documentRow = register.getByTestId('account-certificate-payment-table').locator('tbody tr').filter({hasText:accountCertificateId});
  await expect(documentRow).toBeVisible();
  await expect(documentRow.locator('button')).toHaveCount(0);
  await documentRow.focus();
  await documentRow.press('Enter');

  const document = page.getByRole('dialog', { name: 'Sohojkor payment certificate' });
  await expect(document.getByTestId('payment-certificate-document')).toBeVisible();
  await expect(document.getByTestId('payment-certificate-reference')).toContainText('SK-PC-' + accountCertificateId);
  await expect(document.getByTestId('payment-certificate-total')).toContainText('130');
  await expect(document.getByTestId('payment-certificate-document')).toContainText('Nusrat Jahan');
  await expect(document.getByRole('button', { name: 'Download', exact: true })).toBeVisible();
  await expect(document.getByRole('button', { name: 'Print certificate', exact: true })).toBeVisible();
});

test('F-168 / US-169 restores the account payment register after a temporary document-read failure', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Representative recovery breakpoint.');
  const fixture = await installCertificateAccountFixture(page, accountCertificateOwner, true);
  await page.goto('/?action=certificates');
  await expect(page.getByRole('alert')).toContainText('Payment records are temporarily unavailable.');
  expect(fixture.ledgerRequests.length).toBeGreaterThan(0);

  fixture.enableLedger();
  await page.reload();
  const register = page.getByTestId('account-certificate-record-register');
  const row=register.getByTestId('account-certificate-payment-table').locator('tbody tr').filter({hasText:accountCertificateId});
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('transaction-reference')).toHaveText(accountCertificateId);
  await expect(row.locator('button')).toHaveCount(0);
  await row.click();
  await expect(page.getByTestId('payment-certificate-document')).toBeVisible();
  await expect(page.getByTestId('payment-certificate-reference')).toContainText('SK-PC-'+accountCertificateId);
  expect(fixture.ledgerRequests.length).toBeGreaterThan(1);
});

test('F-168 / US-169 keeps a different signed-in taxpayer document list owner-scoped', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-375', 'Representative account privacy breakpoint.');
  await installCertificateAccountFixture(page, accountCertificateOther);
  await page.goto('/?action=certificates');
  await expect(page.getByTestId('issued-tax-credit-certificates'))
    .toContainText('No issuer-verified tax credit certificates are available');
  const register = page.getByTestId('account-certificate-record-register');
  await expect(register).toContainText('No payment records in this summary.');
  await expect(register.getByText(accountCertificateId, { exact: true })).toHaveCount(0);
  await expect(register.getByText('Nusrat Jahan', { exact: true })).toHaveCount(0);
});


test('F-172 signed-in certificate parent deep link reads only its original Taxpayer SQL owner', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Representative signed-in owner device.');
  await installCertificateAccountFixture(page, accountCertificateOwner);
  await page.goto('/?action=payment_details&transactionId=' + accountCertificateId);
  const certificate = page.getByTestId('payment-certificate-document');
  await expect(certificate).toBeVisible();
  await expect(certificate).toContainText('Nusrat Jahan');
  await expect(page.getByTestId('payment-certificate-reference'))
    .toContainText('SK-PC-' + accountCertificateId);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('F-172 signed-in certificate parent cannot be read through another owner', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-375', 'Representative signed-in privacy device.');
  await installCertificateAccountFixture(page, accountCertificateOther);
  await page.goto('/?action=payment_details&transactionId=' + accountCertificateId);
  await expect(page.getByRole('alert'))
    .toContainText('Payment record is not linked to this account');
  await expect(page.getByTestId('payment-certificate-document')).toHaveCount(0);
});


for (const [language, project] of [['en', 'desktop-1280'], ['bn', 'mobile-375']] as const) {
  test('F-129 / US-050 authenticated owner finds saved receipt in a new browser by reference (' + language + ')', async ({ page }, info) => {
    test.skip(info.project.name !== project, 'Representative bilingual/account devices.');
    const fixture = await installCertificateAccountFixture(page, accountCertificateOwner);
    await page.goto('/?action=verify' + (language === 'bn' ? '&lang=bn' : ''));
    const dialog = page.getByRole('dialog').filter({ has: page.locator('.receipt-lookup') });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('textbox', {
      name: language === 'bn' ? 'চালান, টোকেন বা লেনদেনের রেফারেন্স' : 'Challan, token or transaction reference'
    }).fill('ACS-2026-00130');
    // Verified owner: no guest-mobile proof, no unscoped Office payment reads.
    await dialog.getByRole('button', { name: language === 'bn' ? 'রেকর্ড খুঁজুন' : 'Search records' }).click();
    const paper = dialog.locator('.receipt-view__paper');
    await expect(paper).toBeVisible();
    await expect(paper).toContainText('ACS-2026-00130');
    await expect(paper).toContainText('Nusrat Jahan');
    await expect(paper).toContainText('130');
    expect(fixture.ledgerRequests.length).toBeGreaterThan(0);
  });
}

test('F-129 / US-050 another account cannot recover an owner receipt by reference alone', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Owner isolation representative.');
  const fixture = await installCertificateAccountFixture(page, accountCertificateOther);
  await page.goto('/?action=verify');
  const dialog = page.getByRole('dialog').filter({ has: page.locator('.receipt-lookup') });
  await dialog.getByRole('textbox', { name: 'Challan, token or transaction reference' }).fill('ACS-2026-00130');
  await dialog.getByRole('button', { name: 'Search records' }).click();
  await expect(dialog.getByRole('heading', { name: 'No matching record' })).toBeVisible();
  await expect(dialog.locator('.receipt-view__paper')).toHaveCount(0);
  expect(fixture.ledgerRequests.length).toBeGreaterThan(0);
});

test('F-129 / US-050 wrong supplied receipt mobile denies an otherwise owned reference', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Receipt mobile mismatch representative.');
  await installCertificateAccountFixture(page, accountCertificateOwner);
  await page.goto('/?action=verify');
  const dialog = page.getByRole('dialog').filter({ has: page.locator('.receipt-lookup') });
  await dialog.getByRole('textbox', { name: 'Challan, token or transaction reference' }).fill('ACS-2026-00130');
  await dialog.getByRole('textbox', { name: 'Receipt mobile number' }).fill('01700000000');
  await dialog.getByRole('button', { name: 'Search records' }).click();
  await expect(dialog.getByRole('heading', { name: 'No matching record' })).toBeVisible();
  await expect(dialog.locator('.receipt-view__paper')).toHaveCount(0);
});

test('F-129 / US-050 owner SQL outage is not reported as a missing payment', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Readback outage representative.');
  await installCertificateAccountFixture(page, accountCertificateOwner, true);
  await page.goto('/?action=verify');
  const dialog = page.getByRole('dialog').filter({ has: page.locator('.receipt-lookup') });
  await dialog.getByRole('textbox', { name: 'Challan, token or transaction reference' }).fill('ACS-2026-00130');
  await dialog.getByRole('button', { name: 'Search records' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'No matching record' })).toHaveCount(0);
  await expect(dialog.locator('.receipt-view__paper')).toHaveCount(0);
});

test('F-129 US-050 targeted owner RPC refuses ambiguous/malformed source instead of scanning another session',async({page},info)=>{
 test.skip(info.project.name!=='desktop-1280','Representative malformed source');
 await installCertificateAccountFixture(page,accountCertificateOwner);
 await page.route(accountCertificateBackend+'/rest/v1/rpc/taxpay_my_story1_payment_by_reference',async route=>{
   await route.fulfill({status:200,contentType:'application/json',
     headers:{'access-control-allow-origin':'*'},
     body:JSON.stringify({...accountCertificatePayment,
       details:{...accountCertificatePayment.details,receiptReference:'OTHER-REFERENCE',
         receiptSnapshot:{...accountCertificateSnapshot,challanNo:'OTHER-REFERENCE'}}})});
 });
 await page.goto('/?action=verify');
 const modal=page.getByRole('dialog',{name:'Payment status & receipt'});
 await modal.getByRole('textbox',{name:'Challan, token or transaction reference'}).fill('ACS-2026-00130');
 await modal.getByRole('button',{name:'Search records'}).click();
 await expect(modal.getByRole('alert')).toBeVisible();
 await expect(modal.locator('.receipt-view')).toHaveCount(0);
 await expect(modal.getByRole('heading',{name:'No matching record'})).toHaveCount(0);
});

test('verified SQL owner receipt lookup exposes one shared three-action footer, not guest actions', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Run the owner permission check on desktop; shared receipt UI covers mobile.');
  await installCertificateAccountFixture(page, accountCertificateOwner);
  await page.goto('/?action=verify');
  const modal=page.getByRole('dialog',{name:'Payment status & receipt'});
  await expect(modal).toBeVisible();
  await modal.getByRole('textbox',{name:'Challan, token or transaction reference'}).fill('ACS-2026-00130');
  await modal.getByRole('button',{name:'Search records'}).click();
  await expect(modal.locator('.receipt-view__paper')).toContainText('ACS-2026-00130');
  await expect(modal.locator('.receipt-view__actions--transaction')).toHaveCount(1);
  await expect(modal.getByRole('button',{name:'Download',exact:true})).toBeVisible();
  await expect(modal.getByTestId('receipt-pay-again')).toBeVisible();
  await expect(modal.getByTestId('receipt-apply-correction')).toBeEnabled();
  await modal.getByTestId('receipt-apply-correction').click();
  await expect(page).toHaveURL(/action=corrections/);
});

test('another signed-in account cannot unlock payment correction or Pay Again from an unowned reference', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Run the owner-isolation check on desktop.');
  await installCertificateAccountFixture(page, accountCertificateOther);
  await page.goto('/?action=verify');
  const modal=page.getByRole('dialog',{name:'Payment status & receipt'});
  await modal.getByRole('textbox',{name:'Challan, token or transaction reference'}).fill('ACS-2026-00130');
  await modal.getByRole('button',{name:'Search records'}).click();
  await expect(modal.getByRole('button',{name:'Search records'})).toBeVisible();
  await expect(modal.getByTestId('receipt-pay-again')).toHaveCount(0);
  await expect(modal.getByTestId('receipt-apply-correction')).toHaveCount(0);
});

async page => {
  const backend = 'https://nbr-taxpay-test.invalid';
  const owner = {
    id: '00000000-0000-4000-8000-000000000202',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'fixture-owner@example.invalid',
    app_metadata: { provider: 'email' },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z'
  };
  const payload = Buffer.from(JSON.stringify({
    sub: owner.id,
    aud: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 7200
  })).toString('base64url');
  const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' + payload + '.fixture';

  // 6 consolidated payment transactions sorted ascending by createdAt (matching SQL order)
  const items = [
    // Tx 6: 1 item (Advance tax)
    { paymentId: '00000000-0000-4000-8000-000000000506', eventId: 'p506:alloc:1', receiptReference: 'CH-2026-506', assessmentYear: '2026-27', amountMinor: 310000, createdAt: '2026-08-05T10:10:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a506-1', headId: '121', serviceCode: 'ADVANCE_TAX', payerName: 'Mahfuzur Rahman', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null },
    // Tx 5: 1 item (Gift tax)
    { paymentId: '00000000-0000-4000-8000-000000000505', eventId: 'p505:alloc:1', receiptReference: 'CH-2026-505', assessmentYear: '2026-27', amountMinor: 1200000, createdAt: '2026-08-06T16:45:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a505-1', headId: '148', serviceCode: 'GIFT_TAX', payerName: 'Farhana Akter', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null },
    // Tx 4: 1 item (Demand)
    { paymentId: '00000000-0000-4000-8000-000000000504', eventId: 'p504:alloc:1', receiptReference: 'CH-2026-504', assessmentYear: '2026-27', amountMinor: 425000, createdAt: '2026-08-07T08:00:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a504-1', headId: '1', serviceCode: 'ASSESSED_DEMAND', payerName: 'Tariq Mahmud', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null },
    // Tx 3: 2 items (Other tax)
    { paymentId: '00000000-0000-4000-8000-000000000503', eventId: 'p503:alloc:1', receiptReference: 'CH-2026-503', assessmentYear: '2025-26', amountMinor: 100000, createdAt: '2026-08-08T11:00:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a503-1', headId: '148', serviceCode: 'OTHER_TAX_PAYMENT', payerName: 'Kamrul Hasan', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null },
    { paymentId: '00000000-0000-4000-8000-000000000503', eventId: 'p503:alloc:2', receiptReference: 'CH-2026-503', assessmentYear: '2025-26', amountMinor: 50000, createdAt: '2026-08-08T11:00:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a503-2', headId: '6', serviceCode: 'OTHER_TAX_PAYMENT', payerName: 'Kamrul Hasan', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null },
    // Tx 2: 1 item (Source tax deposit)
    { paymentId: '00000000-0000-4000-8000-000000000502', eventId: 'p502:alloc:1', receiptReference: 'CH-2026-502', assessmentYear: '2026-27', amountMinor: 820000, createdAt: '2026-08-09T14:30:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a502-1', headId: '121', serviceCode: 'SOURCE_TAX_DEPOSIT', payerName: 'Nusrat Jahan', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null },
    // Tx 1: 3 items (Return + Advance)
    { paymentId: '00000000-0000-4000-8000-000000000501', eventId: 'p501:alloc:1', receiptReference: 'CH-2026-501', assessmentYear: '2026-27', amountMinor: 150000, createdAt: '2026-08-10T09:15:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a501-1', headId: '121', serviceCode: 'ADVANCE_TAX', payerName: 'Rafiqul Islam', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null },
    { paymentId: '00000000-0000-4000-8000-000000000501', eventId: 'p501:alloc:2', receiptReference: 'CH-2026-501', assessmentYear: '2026-27', amountMinor: 250000, createdAt: '2026-08-10T09:15:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a501-2', headId: '125', serviceCode: 'TAX_WITH_RETURN', payerName: 'Rafiqul Islam', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null },
    { paymentId: '00000000-0000-4000-8000-000000000501', eventId: 'p501:alloc:3', receiptReference: 'CH-2026-501', assessmentYear: '2026-27', amountMinor: 50000, createdAt: '2026-08-10T09:15:00Z', recipientTin: null, recordState: 'RECORDED_NOT_CONFIRMED_TAX_CREDIT', allocationId: 'a501-3', headId: '122', serviceCode: 'ADVANCE_TAX', payerName: 'Rafiqul Islam', paymentStatus: 'SIMULATED_SUCCESS', isRead: false, acknowledgedAt: null, isDismissed: false, dismissedAt: null }
  ];

  const seenUrls = [];
  await page.context().route(backend + '/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    seenUrls.push(path);
    const respond = json => route.fulfill({
      json,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization, apikey, content-type, prefer, x-client-info',
        'access-control-allow-methods': 'GET, POST, OPTIONS'
      }
    });
    if (req.method() === 'OPTIONS') return respond({});
    if (path === '/auth/v1/user') return respond(owner);
    if (path.endsWith('/taxpay_account_received_notice_state')) {
      const body = req.postDataJSON() || {};
      const offset = Number(body.p_offset ?? 0);
      const limit = Number(body.p_limit ?? 100);
      return respond({ items, total: items.length, offset, limit, hasMore: false });
    }
    if (path.endsWith('/taxpay_account_received_payment_certificate')) {
      return respond({
        id: '00000000-0000-4000-8000-000000000501',
        paymentTransactionId: '00000000-0000-4000-8000-000000000501',
        challanNo: 'CH-2026-501',
        tokenNumber: '',
        paymentCategory: 'TAX_WITH_RETURN',
        assessmentYear: '2026-27',
        payerName: 'Rafiqul Islam',
        payerTin: '',
        taxpayerName: 'Verified Recipient Name',
        taxpayerTin: '111111111111',
        isRepresentativePayment: true,
        taxZone: 'Zone 4',
        taxCircle: 'Circle 82',
        isWithholding: false,
        allocationItems: [
          { allocationId: 'a501-1', amountMinor: 150000, assessmentYear: '2026-27', taxpayerTin: '111111111111', taxpayerName: 'Verified Recipient Name', paymentServiceEn: 'Advance tax payment', paymentServiceBn: 'অগ্রিম কর পরিশোধ', economicCode: '111' },
          { allocationId: 'a501-2', amountMinor: 250000, assessmentYear: '2026-27', taxpayerTin: '111111111111', taxpayerName: 'Verified Recipient Name', paymentServiceEn: 'Tax with Return', paymentServiceBn: 'রিটার্নের সাথে কর', economicCode: '111' },
          { allocationId: 'a501-3', amountMinor: 50000, assessmentYear: '2026-27', taxpayerTin: '111111111111', taxpayerName: 'Verified Recipient Name', paymentServiceEn: 'Advance tax u/s 68A', paymentServiceBn: 'অগ্রিম কর ধারা ৬৮এ', economicCode: '111' }
        ],
        items: [
          { headId: 121, headNameEn: 'Advance tax payment', economicCode: '111', taxAmount: 1500, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 1500 },
          { headId: 125, headNameEn: 'Tax with Return', economicCode: '111', taxAmount: 2500, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 2500 },
          { headId: 122, headNameEn: 'Advance tax u/s 68A', economicCode: '111', taxAmount: 500, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 500 }
        ],
        totalAmount: 4500,
        paymentMethod: 'BKASH',
        gatewayTransactionId: '00000000-0000-4000-8000-000000000501',
        treasuryStatus: 'GATEWAY_SUCCESS',
        taxCreditStatus: 'PENDING_RECONCILIATION',
        createdAt: '2026-08-10T09:15:00Z',
        completedAt: '2026-08-10T09:15:00Z',
        isSimulatedDemo: true
      });
    }
    return respond([]);
  });

  await page.addInitScript(({ user, token }) => {
    localStorage.setItem('sb-nbr-taxpay-test-auth-token', JSON.stringify({
      access_token: token,
      refresh_token: 'fixture-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 7200,
      user
    }));
  }, { user: owner, token });

  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('http://127.0.0.1:4173/?action=history&lang=en', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);

  const list = page.getByTestId('received-payment-card-list');
  const visible = await list.isVisible().catch(() => false);
  const metrics = visible ? await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('[data-testid="received-payment-card"]'));
    const body = document.querySelector('.received-payment-cards-modal .taxpay-modal__body');
    const bodyRect = body ? body.getBoundingClientRect() : null;
    const footer = document.querySelector('.received-payment-cards-modal .taxpay-modal__footer');
    const visibleCards = bodyRect ? cards.filter(c => {
      const r = c.getBoundingClientRect();
      return r.top < bodyRect.bottom - 4 && r.bottom > bodyRect.top + 4;
    }).length : 0;
    const closeBtn = document.querySelector('.received-payment-cards-modal .taxpay-modal__close');
    const bottomClose = document.querySelector('.received-payment-cards-modal .taxpay-modal__footer-close');
    return {
      cardCount: cards.length,
      visibleCardsInViewport: visibleCards,
      bodyScrollH: body ? body.scrollHeight : 0,
      bodyClientH: body ? body.clientHeight : 0,
      hasFooter: Boolean(footer && footer.offsetHeight > 0),
      hasTopX: Boolean(closeBtn),
      hasBottomClose: Boolean(bottomClose),
      itemCounts: cards.map(c => c.querySelector('[data-testid="received-payment-card-item-count"]')?.textContent)
    };
  }) : null;

  if (visible) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: '.playwright-cli/c4-received-cards-1280.png' });
    // Open View Certificate on first card
    await list.getByTestId('received-payment-card').first().getByRole('button', { name: 'View Certificate', exact: true }).click();
    const certVisible = await page.waitForSelector('[data-testid="payment-certificate-document"]', { timeout: 4000 }).then(() => true).catch(() => false);
    if (!certVisible) {
      const dlgText = await page.locator('[role="dialog"]').innerText().catch(() => '');
      const dbg = { visible, seenUrls, metrics, certVisible, dlgText };
      await page.evaluate(s => { window.name = s; }, JSON.stringify(dbg));
      return dbg;
    }
    await page.waitForTimeout(400);
    await page.screenshot({ path: '.playwright-cli/c4-received-cert-1280.png' });
    const certChecks = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      const btns = Array.from(dlg ? dlg.querySelectorAll('button') : []).map(b => b.textContent?.trim());
      return {
        buttons: btns,
        hasPrint: btns.some(t => /print/i.test(t || '')),
        hasPayAgain: btns.some(t => /pay again/i.test(t || '')),
        hasBack: btns.some(t => /back/i.test(t || '')),
        hasReport: btns.some(t => /report payment/i.test(t || '')),
        hasDownload: btns.some(t => /download/i.test(t || '')),
        hasCorrection: btns.some(t => /apply for correction/i.test(t || ''))
      };
    });
    // Back to cards list, check 320px mobile
    await page.locator('[role="dialog"]').getByRole('button', { name: 'Back', exact: true }).click();
    await page.waitForSelector('[data-testid="received-payment-card-list"]', { timeout: 4000 });
    await page.setViewportSize({ width: 320, height: 680 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: '.playwright-cli/c4-received-cards-320.png' });
    const mobOverflow = await page.evaluate(() => ({
      docScrollW: document.documentElement.scrollWidth,
      winW: window.innerWidth
    }));
    // BN language desktop check
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto('http://127.0.0.1:4173/?action=history&lang=bn', { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="received-payment-card-list"]', { timeout: 6000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: '.playwright-cli/c4-received-cards-bn-1280.png' });
    const res = { visible, seenUrls, metrics, certChecks, mobOverflow };
    await page.evaluate(s => { window.name = s; }, JSON.stringify(res));
    return res;
  }
  const out = {
    visible,
    seenUrls,
    lsKeys: await page.evaluate(() => Object.keys(localStorage)),
    ssKeys: await page.evaluate(() => Object.keys(sessionStorage)),
    bodyText: (await page.locator('body').innerText()).slice(0, 400)
  };
  await page.evaluate(s => { document.body.dataset.debug = s; }, JSON.stringify(out));
  return out;
}

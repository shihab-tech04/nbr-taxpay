import { expect, test } from '@playwright/test';

const API_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'apikey, content-type, x-taxpay-guest-capability',
};

const HEAD1_EN = 'Tax with Return - Individual Taxpayers (Section 173)';
const HEAD1_BN = 'রিটার্নের সাথে প্রদেয় কর - ব্যক্তি করদাতা (ধারা ১৭৩)';
const HEAD2_EN = 'Tax with Return - Company & Corporate Taxpayers (Section 173)';
const HEAD2_BN = 'রিটার্নের সাথে প্রদেয় কর - কোম্পানি করদাতা (ধারা ১৭৩)';

test.describe('Priority 01 Tax Correction Modal & Form Rev01 Contract', () => {
  test('connected contextual correction modal enforces 3 groups, 10 fields, source-bound multi-allocation TIN/circle, validation & Cancel in EN/BN', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280' && info.project.name !== 'mobile-375', 'Verify desktop and 375 mobile viewports');
    const mobile = info.project.name === 'mobile-375';
    const paymentId = '00000000-0000-4000-8000-000000009101';
    const refNo = 'AC-2026-09-MULTI-9101';
    const allocation1Id = 'alloc-multi-01';
    const allocation2Id = 'alloc-multi-02';
    const postedPayloads: Array<Record<string, unknown>> = [];

    await page.addInitScript(() => {
      sessionStorage.setItem('taxpay-taxpayer-preview-user', 'user1');
      sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify({
        profileId: 'user1',
        capability: 'B'.repeat(43),
        paymentSessionId: '00000000-0000-4000-8000-000000009100',
        language: 'en',
        selectedListId: null,
      }));
    });

    await page.route('**/auth/v1/user', route => route.fulfill({
      status: 401, contentType: 'application/json', body: '{"message":"No session"}',
    }));

    const detailsPayload = {
      payerName: 'Payer One',
      payerTin: '999999999999',
      taxpayerName: 'Payer One',
      taxpayerTin: '999999999999',
      taxCircle: 'Circle 01',
      assessmentYear: '2025-2026',
      paymentMethod: 'BKASH',
      challanNo: refNo,
      allocationContractVersion: 5,
      allocations: [
        {
          allocationId: allocation1Id,
          taxpayerName: 'Recipient Alpha',
          taxpayerTin: '555111222333',
          paymentServiceEn: HEAD1_EN,
          paymentServiceBn: HEAD1_BN,
          assessmentYear: '2025-2026',
          amountMinor: 200000,
          headId: 1,
          economicCode: '1-1141-0010-0101',
          taxCircle: 'Circle 14',
        },
        {
          allocationId: allocation2Id,
          taxpayerName: 'Recipient Beta',
          taxpayerTin: '888444555666',
          paymentServiceEn: HEAD2_EN,
          paymentServiceBn: HEAD2_BN,
          assessmentYear: '2024-2025',
          amountMinor: 300000,
          headId: 2,
          economicCode: '1-1141-0010-0102',
          taxCircle: 'Circle 88',
        },
      ],
      lines: [
        { beneficiary: 'Recipient Alpha', category: 'OTHER_TAX_PAYMENT', assessmentYear: '2025-2026', amountMinor: 200000, taxpayerTin: '555111222333', headId: 1 },
        { beneficiary: 'Recipient Beta', category: 'OTHER_TAX_PAYMENT', assessmentYear: '2024-2025', amountMinor: 300000, taxpayerTin: '888444555666', headId: 2 },
      ],
      receiptLines: [
        { taxpayerName: 'Recipient Alpha', taxpayerTin: '555111222333', economicCode: '1-1141-0010-0101', headNameEn: HEAD1_EN, headNameBn: HEAD1_BN, headId: 1, assessmentYear: '2025-2026', taxAmount: 2000, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 2000 },
        { taxpayerName: 'Recipient Beta', taxpayerTin: '888444555666', economicCode: '1-1141-0010-0102', headNameEn: HEAD2_EN, headNameBn: HEAD2_BN, headId: 2, assessmentYear: '2024-2025', taxAmount: 3000, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 3000 },
      ],
      receiptSnapshot: {
        id: 'rcpt-multi-9101',
        paymentTransactionId: paymentId,
        paymentCategory: 'OTHER_TAX_PAYMENT',
        challanNo: refNo,
        tokenNumber: 'TOK-9101',
        transactionDate: '2026-12-01T10:30:00Z',
        assessmentYear: '2025-2026',
        taxpayerTin: '999999999999',
        taxpayerName: 'Payer One',
        taxZone: 'Zone 1',
        taxCircle: 'Circle 01',
        payerName: 'Payer One',
        payerTin: '999999999999',
        gatewayTransactionId: paymentId,
        paymentMethod: 'BKASH',
        totalAmount: 5000,
        totalInWords: 'Five thousand taka only',
        treasuryStatus: 'TREASURY_SCROLLED',
        taxCreditStatus: 'PENDING_RECONCILIATION',
        isSimulatedDemo: true,
        items: [
          { headId: 1, economicCode: '1-1141-0010-0101', headNameEn: HEAD1_EN, taxAmount: 2000, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 2000 },
          { headId: 2, economicCode: '1-1141-0010-0102', headNameEn: HEAD2_EN, taxAmount: 3000, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 3000 },
        ],
        allocationItems: [
          { allocationId: allocation1Id, taxpayerName: 'Recipient Alpha', taxpayerTin: '555111222333', paymentServiceEn: HEAD1_EN, paymentServiceBn: HEAD1_BN, assessmentYear: '2025-2026', amountMinor: 200000, economicCode: '1-1141-0010-0101', taxCircle: 'Circle 14' },
          { allocationId: allocation2Id, taxpayerName: 'Recipient Beta', taxpayerTin: '888444555666', paymentServiceEn: HEAD2_EN, paymentServiceBn: HEAD2_BN, assessmentYear: '2024-2025', amountMinor: 300000, economicCode: '1-1141-0010-0102', taxCircle: 'Circle 88' },
        ],
      },
    };

    const listItem = {
      id: paymentId,
      service: 'OTHER_TAX_PAYMENT',
      amountMinor: 500000,
      status: 'SIMULATED_SUCCESS',
      createdAt: '2026-12-01T10:30:00Z',
      details: detailsPayload,
    };

    await page.route(url => url.pathname.includes('/demo-story1-taxpay/payments'), async route => {
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: API_HEADERS }); return; }
      const urlPath = new URL(route.request().url()).pathname;
      if (urlPath.endsWith('/payments/' + paymentId)) {
        await route.fulfill({
          status: 200, headers: API_HEADERS, contentType: 'application/json',
          body: JSON.stringify({
            success: true, simulationOnly: true,
            data: { id: paymentId, status: 'SIMULATED_SUCCESS', createdAt: listItem.createdAt, data: listItem },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200, headers: API_HEADERS, contentType: 'application/json',
        body: JSON.stringify({ success: true, simulationOnly: true, data: { total: 1, items: [listItem] } }),
      });
    });

    await page.route(url => url.pathname.endsWith('/demo-story1-taxpay/corrections'), async route => {
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: API_HEADERS }); return; }
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true, data: [] }) });
        return;
      }
      const body = route.request().postDataJSON() as Record<string, unknown>;
      postedPayloads.push(body);
      await route.fulfill({
        status: 200, headers: API_HEADERS, contentType: 'application/json',
        body: JSON.stringify({
          success: true, simulationOnly: true,
          data: {
            id: '00000000-0000-4000-8000-000000009199',
            paymentId,
            originalReference: refNo,
            allocationIndex: body.allocationIndex ?? null,
            allocationId: body.allocationId ?? null,
            currentAY: '2024-2025',
            proposedAY: body.proposedAY ?? '',
            currentCircle: 'Circle 88',
            proposedCircle: body.proposedCircle ?? '',
            currentHeadCode: '1-1141-0010-0102',
            proposedHeadCode: body.proposedHeadCode ?? '',
            reason: body.reason ?? '',
            createdAt: '2026-12-08T12:00:00Z',
            status: 'RECORDED',
            officeSyncState: 'ACKNOWLEDGED',
            reviewState: 'PENDING_OFFICER',
          },
        }),
      });
    });

    await page.goto('/?action=history');
    const row = page.getByTestId('user1-synthetic-workspace').locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').filter({ hasText: paymentId });
    await expect(row).toBeVisible();
    await row.click();

    const detailsModal = page.getByRole('dialog');
    await detailsModal.getByRole('button', { name: 'Apply for Correction' }).click();

    const modal = page.getByRole('dialog', { name: 'Request payment correction' });
    await expect(modal).toBeVisible();

    // 3 fieldsets with exact legends
    const legends = modal.locator('fieldset > legend');
    await expect(legends).toHaveText(['Payment details', 'Requested changes', 'Reason and supporting evidence']);

    // Reference is preselected and locked; allocation is required; TIN & circle unavailable until allocation picked
    await expect(modal.locator('#correction-challan')).toHaveValue(refNo);
    await expect(modal.locator('#correction-challan')).toBeDisabled();
    await expect(modal.locator('#correction-tin')).toHaveValue('');
    await expect(modal.locator('#correction-tin')).toHaveAttribute('placeholder', 'Select an allocation first');
    await expect(modal.locator('#correction-current-year')).toHaveValue('');
    await expect(modal.locator('#correction-current-circle')).toHaveValue('');
    await expect(modal.locator('#correction-proposed-year')).toBeDisabled();
    await expect(modal.locator('#correction-proposed-circle')).toBeDisabled();
    await expect(modal.locator('#correction-proposed-head')).toBeDisabled();

    const footerSubmit = modal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Submit correction request' });
    const footerCancel = modal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Cancel' });
    await expect(footerSubmit).toBeDisabled();
    await expect(footerCancel).toBeEnabled();

    // No horizontal overflow inside modal or viewport
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    // Selecting allocation 2 reveals Recipient Beta's masked TIN, AY 2024-2025, head code & caption;
    // because confirmedPaymentCertificate strips per-allocation taxCircle on multi-allocation receipts,
    // current circle must NOT fall back to parent payer's Circle 01 (Rev12 A2).
    await modal.locator('#correction-allocation').selectOption('1');
    await expect(modal.locator('#correction-tin')).toHaveValue('888*********');
    await expect(modal.locator('#correction-current-year')).toHaveValue('2024-2025');
    await expect(modal.locator('#correction-current-circle')).toHaveValue('');
    await expect(modal.locator('#correction-current-circle')).toHaveAttribute('placeholder', 'Not recorded');
    await expect(modal.locator('#correction-current-head')).toHaveValue('1-1141-0010-0102');
    await expect(modal.locator('#correction-current-head-name')).toContainText(HEAD2_EN);
    await expect(modal.locator('#correction-proposed-head')).toHaveValue('');
    await expect(footerSubmit).toBeEnabled();

    // Validation: no-op proposal (all fields left "No change") fails and focuses Proposed assessment year
    await modal.locator('#correction-reason').fill('Attempting no-op submission with valid reason length.');
    await footerSubmit.click();
    await expect(modal.getByRole('alert')).toContainText('Choose at least one different year, circle or payment head');
    await expect(modal.locator('#correction-proposed-year')).toBeFocused();

    // Validation: short reason fails and retains entered proposal
    await modal.locator('#correction-proposed-circle').fill('Circle 99');
    await modal.locator('#correction-reason').fill('Too short');
    await footerSubmit.click();
    await expect(modal.getByRole('alert')).toContainText('at least 10 characters');
    await expect(modal.locator('#correction-proposed-circle')).toHaveValue('Circle 99');
    await expect(modal.locator('#correction-reason')).toBeFocused();

    // Verify footer Cancel stays completely inside viewport (no clipping on mobile-375 or desktop)
    const cancelBox = await footerCancel.boundingBox();
    const viewport = page.viewportSize()!;
    expect(cancelBox).not.toBeNull();
    expect(cancelBox!.height).toBeGreaterThanOrEqual(44);
    expect(cancelBox!.y + cancelBox!.height).toBeLessThanOrEqual(viewport.height + 1);

    // Valid submission preserves exact allocationIndex=1 and allocationId=alloc-multi-02
    const validReason = 'Correcting circle for Recipient Beta allocation.';
    await modal.locator('#correction-reason').fill(validReason);
    await footerSubmit.click();
    await expect(modal.getByRole('status').filter({ hasText: 'Request recorded:' })).toBeVisible();
    expect(postedPayloads).toHaveLength(1);
    expect(postedPayloads[0]).toMatchObject({
      paymentId,
      allocationIndex: 1,
      allocationId: allocation2Id,
      proposedCircle: 'Circle 99',
      reason: validReason,
    });

    // Footer Cancel closes cleanly and restores focus to the originating transaction row/card
    await footerCancel.click();
    await expect(modal).toHaveCount(0);
    await expect(row).toBeFocused();

    // Switch to 320px and BN check on mobile via language toggle
    if (mobile) {
      await page.setViewportSize({ width: 320, height: 740 });
      await page.getByRole('button', { name: /বাংলা/ }).first().click();
      const bnRow = page.getByTestId('user1-synthetic-workspace').locator('li.taxpay-mobile-table-card[role="button"]:visible').filter({ hasText: paymentId });
      await bnRow.click();
      await page.getByRole('dialog').getByRole('button', { name: 'সংশোধনের আবেদন' }).click();
      const bnModal = page.getByRole('dialog', { name: 'পরিশোধ সংশোধনের আবেদন' });
      await expect(bnModal).toBeVisible();
      await expect(bnModal.locator('fieldset > legend')).toHaveText(['পরিশোধের বিবরণ', 'প্রস্তাবিত সংশোধন', 'কারণ ও সমর্থনকারী প্রমাণ']);
      const bnCancel = bnModal.locator('.taxpay-modal__footer').getByRole('button', { name: 'বাতিল করুন' });
      const bnCancelBox = await bnCancel.boundingBox();
      expect(bnCancelBox).not.toBeNull();
      expect(bnCancelBox!.y + bnCancelBox!.height).toBeLessThanOrEqual(741);
      const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow320).toBeLessThanOrEqual(2);
      await bnCancel.click();
      await expect(bnModal).toHaveCount(0);
    }
  });

  test('connected single-allocation vs historical parent-only payment states and standalone Activity entry', async ({ page }) => {
    const singleId = '00000000-0000-4000-8000-000000009201';
    const singleRef = 'AC-2026-09-SINGLE-9201';
    const parentOnlyId = '00000000-0000-4000-8000-000000009202';
    const parentOnlyRef = 'AC-2026-09-LEGACY-9202';

    await page.addInitScript(() => {
      sessionStorage.setItem('taxpay-taxpayer-preview-user', 'user1');
      sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify({
        profileId: 'user1',
        capability: 'C'.repeat(43),
        paymentSessionId: '00000000-0000-4000-8000-000000009200',
        language: 'en',
        selectedListId: null,
      }));
    });

    await page.route('**/auth/v1/user', route => route.fulfill({
      status: 401, contentType: 'application/json', body: '{"message":"No session"}',
    }));

    const singleItem = {
      id: singleId,
      service: 'OTHER_TAX_PAYMENT',
      amountMinor: 150000,
      status: 'SIMULATED_SUCCESS',
      createdAt: '2026-12-02T10:30:00Z',
      details: {
        payerName: 'Payer One',
        payerTin: '999999999999',
        taxpayerName: 'Solo Beneficiary',
        taxpayerTin: '777666555444',
        taxCircle: 'Circle 07',
        assessmentYear: '2025-2026',
        paymentMethod: 'BKASH',
        challanNo: singleRef,
        allocationContractVersion: 5,
        allocations: [
          {
            allocationId: 'alloc-single-01',
            taxpayerName: 'Solo Beneficiary',
            taxpayerTin: '777666555444',
            paymentServiceEn: HEAD1_EN,
            paymentServiceBn: HEAD1_BN,
            assessmentYear: '2025-2026',
            amountMinor: 150000,
            headId: 1,
            economicCode: '1-1141-0010-0101',
            taxCircle: 'Circle 07',
          },
        ],
        lines: [
          { beneficiary: 'Solo Beneficiary', category: 'OTHER_TAX_PAYMENT', assessmentYear: '2025-2026', amountMinor: 150000, taxpayerTin: '777666555444', headId: 1 },
        ],
        receiptLines: [
          { taxpayerName: 'Solo Beneficiary', taxpayerTin: '777666555444', economicCode: '1-1141-0010-0101', headNameEn: HEAD1_EN, headNameBn: HEAD1_BN, headId: 1, assessmentYear: '2025-2026', taxAmount: 1500, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 1500 },
        ],
        receiptSnapshot: {
          id: 'rcpt-single-9201',
          paymentTransactionId: singleId,
          paymentCategory: 'OTHER_TAX_PAYMENT',
          challanNo: singleRef,
          tokenNumber: 'TOK-9201',
          transactionDate: '2026-12-02T10:30:00Z',
          assessmentYear: '2025-2026',
          taxpayerTin: '777666555444',
          taxpayerName: 'Solo Beneficiary',
          taxZone: 'Zone 1',
          taxCircle: 'Circle 07',
          payerName: 'Payer One',
          payerTin: '999999999999',
          gatewayTransactionId: singleId,
          paymentMethod: 'BKASH',
          totalAmount: 1500,
          totalInWords: 'One thousand five hundred taka only',
          treasuryStatus: 'TREASURY_SCROLLED',
          taxCreditStatus: 'PENDING_RECONCILIATION',
          isSimulatedDemo: true,
          items: [
            { headId: 1, economicCode: '1-1141-0010-0101', headNameEn: HEAD1_EN, taxAmount: 1500, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 1500 },
          ],
          allocationItems: [
            { allocationId: 'alloc-single-01', taxpayerName: 'Solo Beneficiary', taxpayerTin: '777666555444', paymentServiceEn: HEAD1_EN, paymentServiceBn: HEAD1_BN, assessmentYear: '2025-2026', amountMinor: 150000, economicCode: '1-1141-0010-0101', taxCircle: 'Circle 07' },
          ],
        },
      },
    };

    const parentOnlyItem = {
      id: parentOnlyId,
      service: 'ADVANCE_TAX',
      amountMinor: 250000,
      status: 'SIMULATED_SUCCESS',
      createdAt: '2026-12-01T08:00:00Z',
      details: {
        payerName: 'Payer One',
        payerTin: '999999999999',
        taxpayerName: 'Historical Entity',
        taxpayerTin: '333222111000',
        taxCircle: 'Circle 12',
        assessmentYear: '2023-2024',
        paymentMethod: 'BKASH',
        receiptReference: parentOnlyRef,
        challanNo: parentOnlyRef,
        lines: [
          { headId: 1, economicCode: '1-1141-0010-0101', headNameEn: HEAD1_EN, taxAmount: 2500, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 2500 },
        ],
      },
    };

    await page.route(url => url.pathname.includes('/demo-story1-taxpay/payments'), async route => {
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: API_HEADERS }); return; }
      const urlPath = new URL(route.request().url()).pathname;
      if (urlPath.endsWith('/payments/' + singleId)) {
        await route.fulfill({
          status: 200, headers: API_HEADERS, contentType: 'application/json',
          body: JSON.stringify({ success: true, simulationOnly: true, data: { id: singleId, status: 'SIMULATED_SUCCESS', createdAt: singleItem.createdAt, data: singleItem } }),
        });
        return;
      }
      if (urlPath.endsWith('/payments/' + parentOnlyId)) {
        await route.fulfill({
          status: 200, headers: API_HEADERS, contentType: 'application/json',
          body: JSON.stringify({ success: true, simulationOnly: true, data: { id: parentOnlyId, status: 'SIMULATED_SUCCESS', createdAt: parentOnlyItem.createdAt, data: parentOnlyItem } }),
        });
        return;
      }
      await route.fulfill({
        status: 200, headers: API_HEADERS, contentType: 'application/json',
        body: JSON.stringify({ success: true, simulationOnly: true, data: { total: 2, items: [singleItem, parentOnlyItem] } }),
      });
    });

    await page.route(url => url.pathname.endsWith('/demo-story1-taxpay/corrections'), async route => {
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: API_HEADERS }); return; }
      await route.fulfill({ status: 200, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true, data: [] }) });
    });

    await page.goto('/?action=history');

    // Open single-allocation payment via Details -> Apply for Correction
    await page.getByTestId('user1-synthetic-workspace').locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').filter({ hasText: singleId }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apply for Correction' }).click();
    const modal = page.getByRole('dialog', { name: 'Request payment correction' });
    await expect(modal).toBeVisible();
    await expect(modal.locator('#correction-tin')).toHaveValue('777*********');
    await expect(modal.locator('#correction-allocation')).toHaveValue(/Solo Beneficiary/);
    await expect(modal.locator('#correction-current-circle')).toHaveValue('Circle 07');
    await modal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Cancel' }).click();

    // Open historical parent-only payment (0 allocations) -> explicit summary message
    await page.getByTestId('user1-synthetic-workspace').locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').filter({ hasText: parentOnlyId }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apply for Correction' }).click();
    await expect(modal).toBeVisible();
    await expect(modal.locator('#correction-allocation')).toHaveAttribute('placeholder', 'Not recorded — parent payment review only');
    await expect(modal.locator('#correction-tin')).toHaveValue('333*********');
    await expect(modal.locator('#correction-current-circle')).toHaveValue('Circle 12');
    await expect(modal.locator('#correction-current-year')).toHaveValue('2023-2024');
    await modal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Cancel' }).click();
  });

  test('non-User1 (user2) standalone Issues & corrections route renders same 3-fieldset ordinary form', async ({ page }) => {
    const paymentId = '00000000-0000-4000-8000-000000009301';
    const refNo = 'AC-2026-09-U2-9301';
    await page.addInitScript(() => {
      sessionStorage.setItem('taxpay-taxpayer-preview-user', 'user2');
      sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify({
        profileId: 'user2',
        capability: 'D'.repeat(43),
        paymentSessionId: '00000000-0000-4000-8000-000000009300',
        language: 'en',
        selectedListId: null,
      }));
    });
    await page.route('**/auth/v1/user', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"No session"}' }));
    const item = {
      id: paymentId,
      service: 'OTHER_TAX_PAYMENT',
      amountMinor: 120000,
      status: 'SIMULATED_SUCCESS',
      createdAt: '2026-12-03T10:00:00Z',
      details: {
        payerName: 'Taxpayer Two', payerTin: '2222222222222', taxpayerName: 'Taxpayer Two', taxpayerTin: '2222222222222',
        taxCircle: 'Circle 02', assessmentYear: '2025-2026', paymentMethod: 'BKASH', challanNo: refNo, allocationContractVersion: 5,
        allocations: [{ allocationId: 'alloc-u2-01', taxpayerName: 'Taxpayer Two', taxpayerTin: '2222222222222', paymentServiceEn: HEAD1_EN, paymentServiceBn: HEAD1_BN, assessmentYear: '2025-2026', amountMinor: 120000, headId: 1, economicCode: '1-1141-0010-0101' }],
        lines: [{ beneficiary: 'Taxpayer Two', category: 'OTHER_TAX_PAYMENT', assessmentYear: '2025-2026', amountMinor: 120000, taxpayerTin: '2222222222222', headId: 1 }],
        receiptLines: [{ taxpayerName: 'Taxpayer Two', taxpayerTin: '2222222222222', economicCode: '1-1141-0010-0101', headNameEn: HEAD1_EN, headNameBn: HEAD1_BN, headId: 1, assessmentYear: '2025-2026', taxAmount: 1200, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 1200 }],
        receiptSnapshot: {
          id: 'rcpt-u2-9301', paymentTransactionId: paymentId, paymentCategory: 'OTHER_TAX_PAYMENT', challanNo: refNo, tokenNumber: 'TOK-9301',
          transactionDate: '2026-12-03T10:00:00Z', assessmentYear: '2025-2026', taxpayerTin: '2222222222222', taxpayerName: 'Taxpayer Two',
          taxZone: 'Zone 1', taxCircle: 'Circle 02', payerName: 'Taxpayer Two', payerTin: '2222222222222', gatewayTransactionId: paymentId,
          paymentMethod: 'BKASH', totalAmount: 1200, totalInWords: 'One thousand two hundred taka only', treasuryStatus: 'TREASURY_SCROLLED', taxCreditStatus: 'PENDING_RECONCILIATION', isSimulatedDemo: true,
          items: [{ headId: 1, economicCode: '1-1141-0010-0101', headNameEn: HEAD1_EN, taxAmount: 1200, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 1200 }],
          allocationItems: [{ allocationId: 'alloc-u2-01', taxpayerName: 'Taxpayer Two', taxpayerTin: '2222222222222', paymentServiceEn: HEAD1_EN, paymentServiceBn: HEAD1_BN, assessmentYear: '2025-2026', amountMinor: 120000, economicCode: '1-1141-0010-0101' }],
        },
      },
    };
    await page.route(url => url.pathname.includes('/demo-story1-taxpay/payments'), async route => {
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: API_HEADERS }); return; }
      const urlPath = new URL(route.request().url()).pathname;
      if (urlPath.endsWith('/payments/' + paymentId)) {
        await route.fulfill({ status: 200, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true, data: { id: paymentId, status: 'SIMULATED_SUCCESS', createdAt: item.createdAt, data: item } }) });
        return;
      }
      await route.fulfill({ status: 200, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true, data: { total: 1, items: [item] } }) });
    });
    const retryRequests: Array<Record<string, unknown>> = [];
    let attempt = 0;
    await page.route(url => url.pathname.endsWith('/demo-story1-taxpay/corrections'), async route => {
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: API_HEADERS }); return; }
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true, data: [] }) });
        return;
      }
      const body = route.request().postDataJSON() as Record<string, unknown>;
      retryRequests.push(body);
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({ status: 503, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'TEMPORARILY_UNAVAILABLE' }) });
        return;
      }
      await route.fulfill({
        status: 200, headers: API_HEADERS, contentType: 'application/json',
        body: JSON.stringify({
          success: true, simulationOnly: true,
          data: {
            id: '00000000-0000-4000-8000-000000009399',
            paymentId,
            originalReference: refNo,
            allocationIndex: body.allocationIndex ?? 0,
            allocationId: body.allocationId ?? 'alloc-u2-01',
            currentAY: '2025-2026',
            proposedAY: body.proposedAY ?? '',
            currentCircle: 'Circle 02',
            proposedCircle: body.proposedCircle ?? '',
            currentHeadCode: '1-1141-0010-0101',
            proposedHeadCode: body.proposedHeadCode ?? '',
            reason: body.reason ?? '',
            createdAt: '2026-12-09T10:00:00Z',
            status: 'RECORDED',
            officeSyncState: 'ACKNOWLEDGED',
            reviewState: 'PENDING_OFFICER',
          },
        }),
      });
    });

    await page.goto('/?action=corrections');
    const standaloneForm = page.getByTestId('correction-request-form');
    await expect(standaloneForm).toBeVisible();
    await expect(standaloneForm.locator('fieldset > legend')).toHaveText(['Payment details', 'Requested changes', 'Reason and supporting evidence']);
    await expect(standaloneForm.locator('#correction-challan')).toBeEnabled();
    await expect(standaloneForm.locator('#correction-challan')).toContainText(refNo);
    await expect(standaloneForm.locator('#correction-tin')).toHaveValue('222**********');

    // First submit fails (503) -> inputs retained; retry reuses identical requestKey
    await standaloneForm.locator('#correction-proposed-circle').fill('Circle 15');
    await standaloneForm.locator('#correction-reason').fill('User2 standalone correction retry idempotency test.');
    await standaloneForm.getByRole('button', { name: 'Submit correction request' }).click();
    await expect(page.locator('#correction-form-error')).toContainText('Your entries are preserved; retry to safely recover');
    await expect(standaloneForm.locator('#correction-proposed-circle')).toHaveValue('Circle 15');
    await expect(standaloneForm.locator('#correction-reason')).toHaveValue('User2 standalone correction retry idempotency test.');

    await standaloneForm.getByRole('button', { name: 'Submit correction request' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Request recorded:' })).toBeVisible();
    expect(retryRequests).toHaveLength(2);
    expect(typeof retryRequests[0].requestKey).toBe('string');
    expect(retryRequests[1].requestKey).toBe(retryRequests[0].requestKey);
    expect(retryRequests[1].allocationId).toBe('alloc-u2-01');
  });

  test('authenticated Corrections route (CorrectionInquiries) uses shared 3-fieldset presentation while preserving SQL contract', async ({ page }) => {
    const supabaseUrl = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321';
    const storageKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
    const owner = {
      id: '00000000-0000-4000-8000-000000009401',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'auth-corr@example.invalid',
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    };
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const claims = Buffer.from(JSON.stringify({ sub: owner.id, aud: 'authenticated', exp: expiresAt })).toString('base64url');
    const accessToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${claims}.fixture`;

    await page.addInitScript(({ storageKey, owner, accessToken, expiresAt }) => {
      localStorage.setItem(storageKey, JSON.stringify({
        access_token: accessToken,
        refresh_token: 'fixture-refresh',
        expires_at: expiresAt,
        user: owner,
      }));
    }, { storageKey, owner, accessToken, expiresAt });

    await page.route(`${supabaseUrl}/**`, async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: API_HEADERS });
      if (url.pathname === '/auth/v1/user') return route.fulfill({ json: owner, headers: API_HEADERS });
      if (url.pathname === '/rest/v1/rpc/taxpay_claim_office_initiated_corrections') return route.fulfill({ json: 0, headers: API_HEADERS });
      return route.fulfill({ json: [], headers: API_HEADERS });
    });

    await page.goto('/?action=corrections');
    const authForm = page.locator('form.taxpay-correction-form');
    await expect(authForm).toBeVisible();
    await expect(authForm.locator('fieldset > legend')).toHaveText([
      'Payment details',
      'Requested changes',
      'Reason and supporting evidence',
    ]);
    await expect(authForm.getByTestId('correction-case-type')).toHaveValue('CORRECTION_REVIEW');
    // Unsolicited payment report option stays preserved separately alongside correction review
    await authForm.getByTestId('correction-case-type').selectOption('UNSOLICITED_PAYMENT_REPORT');
    await expect(authForm.getByTestId('correction-case-type')).toHaveValue('UNSOLICITED_PAYMENT_REPORT');
  });

  test('Rev12 A1/A3/C2: ambiguous duplicate head/amount shows Not recorded, 10-field EN/BN labels match Appendix A, and 649/650/651 sheet boundary holds', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'Run boundary & multi-viewport capture once on desktop-1280');
    const paymentId = '00000000-0000-4000-8000-000000009501';
    const refNo = 'AC-2026-09-AMBIG-9501';
    const captureShots = process.env.REV12_CAPTURE_SHOTS === '1';

    await page.addInitScript(() => {
      sessionStorage.setItem('taxpay-taxpayer-preview-user', 'user1');
      sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify({
        profileId: 'user1',
        capability: 'E'.repeat(43),
        paymentSessionId: '00000000-0000-4000-8000-000000009500',
        language: 'en',
        selectedListId: null,
      }));
    });
    await page.route('**/auth/v1/user', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"No session"}' }));

    // Ambiguous duplicate head/amount receipt: allocations omit economicCode while
    // receiptSnapshot.items has two identical head/amount lines with CODE-A and CODE-B.
    const ambigItem = {
      id: paymentId,
      service: 'OTHER_TAX_PAYMENT',
      amountMinor: 20000,
      status: 'SIMULATED_SUCCESS',
      createdAt: '2026-12-05T10:00:00Z',
      details: {
        payerName: 'Payer One',
        payerTin: '999999999999',
        taxpayerName: 'Payer One',
        taxpayerTin: '999999999999',
        taxCircle: 'Circle 01',
        assessmentYear: '2025-2026',
        paymentMethod: 'BKASH',
        challanNo: refNo,
        receiptReference: refNo,
        allocations: [
          { allocationId: 'alloc-ambig-A', taxpayerName: 'Taxpayer A', taxpayerTin: '111222333444', assessmentYear: '2025-2026', amountMinor: 10000, headId: 1 },
          { allocationId: 'alloc-ambig-B', taxpayerName: 'Taxpayer B', taxpayerTin: '555666777888', assessmentYear: '2025-2026', amountMinor: 10000, headId: 1 },
        ],
        lines: [
          { headId: 1, headNameEn: HEAD1_EN, taxAmount: 100, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 100 },
          { headId: 1, headNameEn: HEAD1_EN, taxAmount: 100, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 100 },
        ],
        receiptSnapshot: {
          id: 'rcpt-ambig-9501',
          paymentTransactionId: paymentId,
          paymentCategory: 'OTHER_TAX_PAYMENT',
          challanNo: refNo,
          tokenNumber: 'TOK-9501',
          transactionDate: '2026-12-05T10:00:00Z',
          assessmentYear: '2025-2026',
          taxpayerTin: '999999999999',
          taxpayerName: 'Payer One',
          taxZone: 'Zone 1',
          taxCircle: 'Circle 01',
          payerName: 'Payer One',
          payerTin: '999999999999',
          gatewayTransactionId: paymentId,
          paymentMethod: 'BKASH',
          totalAmount: 200,
          totalInWords: 'Two hundred taka only',
          treasuryStatus: 'TREASURY_SCROLLED',
          taxCreditStatus: 'PENDING_RECONCILIATION',
          isSimulatedDemo: true,
          items: [
            { headId: 1, economicCode: 'CODE-A', headNameEn: HEAD1_EN, taxAmount: 100, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 100 },
            { headId: 1, economicCode: 'CODE-B', headNameEn: HEAD1_EN, taxAmount: 100, penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 100 },
          ],
          allocationItems: [
            { allocationId: 'alloc-ambig-A', taxpayerName: 'Taxpayer A', taxpayerTin: '111222333444', paymentServiceEn: HEAD1_EN, paymentServiceBn: HEAD1_BN, assessmentYear: '2025-2026', amountMinor: 10000 },
            { allocationId: 'alloc-ambig-B', taxpayerName: 'Taxpayer B', taxpayerTin: '555666777888', paymentServiceEn: HEAD1_EN, paymentServiceBn: HEAD1_BN, assessmentYear: '2025-2026', amountMinor: 10000 },
          ],
        },
      },
    };

    await page.route(url => url.pathname.includes('/demo-story1-taxpay/payments'), async route => {
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: API_HEADERS }); return; }
      const urlPath = new URL(route.request().url()).pathname;
      if (urlPath.endsWith('/payments/' + paymentId)) {
        await route.fulfill({ status: 200, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true, data: { id: paymentId, status: 'SIMULATED_SUCCESS', createdAt: ambigItem.createdAt, data: ambigItem } }) });
        return;
      }
      await route.fulfill({ status: 200, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true, data: { total: 1, items: [ambigItem] } }) });
    });

    await page.route(url => url.pathname.endsWith('/demo-story1-taxpay/corrections'), async route => {
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: API_HEADERS }); return; }
      await route.fulfill({ status: 200, headers: API_HEADERS, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true, data: [] }) });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?action=history');
    await page.getByTestId('user1-synthetic-workspace').locator('tr[data-clickable-row="true"]:visible').filter({ hasText: paymentId }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apply for Correction' }).click();

    const modal = page.getByRole('dialog', { name: 'Request payment correction' });
    await expect(modal).toBeVisible();
    await modal.locator('#correction-allocation').selectOption('0');

    // A1 + A2: Ambiguous duplicate lines + missing allocation circle show Not recorded, never CODE-B or Circle 01
    await expect(modal.locator('#correction-tin')).toHaveValue('111*********');
    await expect(modal.locator('#correction-current-year')).toHaveValue('2025-2026');
    await expect(modal.locator('#correction-current-circle')).toHaveValue('');
    await expect(modal.locator('#correction-current-circle')).toHaveAttribute('placeholder', 'Not recorded');
    await expect(modal.locator('#correction-current-head')).toHaveValue('');
    await expect(modal.locator('#correction-current-head')).toHaveAttribute('placeholder', 'Not recorded');

    // Exact 10-field contract check (no extra outcome/evidence/upload fields)
    await expect(modal.locator('fieldset > legend')).toHaveText([
      'Payment details',
      'Requested changes',
      'Reason and supporting evidence',
    ]);
    await expect(modal.locator('input[type="file"]')).toHaveCount(0);
    await expect(modal.locator('textarea')).toHaveCount(1);
    for (const id of [
      '#correction-challan',
      '#correction-tin',
      '#correction-allocation',
      '#correction-current-year',
      '#correction-proposed-year',
      '#correction-current-circle',
      '#correction-proposed-circle',
      '#correction-current-head',
      '#correction-proposed-head',
      '#correction-reason',
    ]) {
      await expect(modal.locator(id)).toBeVisible();
    }

    if (captureShots) {
      await page.screenshot({ path: 'docs/evidence/rev12_final/screenshots/rev12-correction-modal-desktop-en.png' });
    }

    // C2: Verify 649px / 650px bottom-sheet vs 651px centered modal boundary on the live correction dialog
    const readSheetMetrics = () => page.evaluate(() => {
      const dialog = document.querySelector('.taxpay-modal[role="dialog"]') as HTMLElement | null;
      const overlay = dialog?.closest('.taxpay-modal__overlay') as HTMLElement | null;
      const body = dialog?.querySelector('.taxpay-modal__body') as HTMLElement | null;
      if (!dialog || !overlay || !body) return null;
      const ovCs = getComputedStyle(overlay);
      const dlgCs = getComputedStyle(dialog);
      const rect = dialog.getBoundingClientRect();
      return {
        alignItems: ovCs.alignItems,
        radiusBottomLeft: parseFloat(dlgCs.borderBottomLeftRadius),
        radiusTopLeft: parseFloat(dlgCs.borderTopLeftRadius),
        bottomGap: Math.round(window.innerHeight - rect.bottom),
        widthDelta: Math.round(window.innerWidth - rect.width),
        bodyOverflowY: getComputedStyle(body).overflowY,
      };
    });

    for (const width of [649, 650]) {
      await page.setViewportSize({ width, height: 844 });
      const m = await readSheetMetrics();
      expect(m).not.toBeNull();
      expect(m!.alignItems).toBe('flex-end');
      expect(m!.radiusBottomLeft).toBe(0);
      expect(m!.radiusTopLeft).toBeGreaterThanOrEqual(16);
      expect(m!.bottomGap).toBeLessThanOrEqual(2);
      expect(m!.widthDelta).toBeLessThanOrEqual(2);
      expect(['auto', 'scroll']).toContain(m!.bodyOverflowY);
    }

    await page.setViewportSize({ width: 651, height: 844 });
    const m651 = await readSheetMetrics();
    expect(m651).not.toBeNull();
    expect(m651!.alignItems).toBe('center');
    expect(m651!.radiusBottomLeft).toBeGreaterThanOrEqual(16);
    expect(m651!.bottomGap).toBeGreaterThan(4);

    if (captureShots) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: 'docs/evidence/rev12_final/screenshots/rev12-correction-modal-mobile-en.png' });
    }

    // Switch to BN and verify exact Bengali dialog title, legends, placeholders, and screenshots
    await modal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Cancel' }).click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: /বাংলা/ }).first().click();
    await page.getByTestId('user1-synthetic-workspace').locator('tr[data-clickable-row="true"]:visible').filter({ hasText: paymentId }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'সংশোধনের আবেদন' }).click();
    const bnModal = page.getByRole('dialog', { name: 'পরিশোধ সংশোধনের আবেদন' });
    await expect(bnModal).toBeVisible();
    await bnModal.locator('#correction-allocation').selectOption('0');
    await expect(bnModal.locator('fieldset > legend')).toHaveText([
      'পরিশোধের বিবরণ',
      'প্রস্তাবিত সংশোধন',
      'কারণ ও সমর্থনকারী প্রমাণ',
    ]);
    await expect(bnModal.locator('#correction-current-circle')).toHaveAttribute('placeholder', 'তথ্য নেই');
    await expect(bnModal.locator('#correction-current-head')).toHaveAttribute('placeholder', 'তথ্য নেই');

    if (captureShots) {
      await page.screenshot({ path: 'docs/evidence/rev12_final/screenshots/rev12-correction-modal-desktop-bn.png' });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: 'docs/evidence/rev12_final/screenshots/rev12-correction-modal-mobile-bn.png' });
    }
  });
});

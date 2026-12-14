import { expect, test, type Locator, type Page } from '@playwright/test';

async function assertNoPageHorizontalOverflow(page: Page, context: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${context}: page horizontal overflow (${metrics.scrollWidth} > ${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

async function assertUnifiedTableComputedContract(table: Locator, label: string) {
  await expect(table, `${label}: unified table should be visible on desktop`).toBeVisible();
  const styles = await table.evaluate((tbl) => {
    const tableCs = getComputedStyle(tbl);
    const th = tbl.querySelector('thead th');
    const td = tbl.querySelector('tbody td');
    const tr = tbl.querySelector('tbody tr');
    const amountCell = tbl.querySelector('tbody td[data-column-key="amount"], tbody td.text-right');
    const thCs = th ? getComputedStyle(th) : null;
    const tdCs = td ? getComputedStyle(td) : null;
    const trCs = tr ? getComputedStyle(tr) : null;
    const amountCs = amountCell ? getComputedStyle(amountCell) : null;
    const buttons = [...tbl.querySelectorAll('tbody button, tbody a[role="button"]')];
    const minButtonHeight = buttons.length
      ? Math.min(...buttons.map((b) => Math.round(b.getBoundingClientRect().height)))
      : null;
    return {
      borderCollapse: tableCs.borderCollapse,
      borderSpacing: tableCs.borderSpacing,
      thFontSize: thCs?.fontSize,
      thFontWeight: thCs?.fontWeight,
      thBg: thCs?.backgroundColor,
      thPadding: thCs?.padding,
      thBorderLeft: thCs?.borderLeftWidth,
      thBorderRight: thCs?.borderRightWidth,
      tdFontSize: tdCs?.fontSize,
      tdFontWeight: tdCs?.fontWeight,
      tdPadding: tdCs?.padding,
      tdBorderLeft: tdCs?.borderLeftWidth,
      tdBorderRight: tdCs?.borderRightWidth,
      trBg: trCs?.backgroundColor,
      amountTextAlign: amountCs?.textAlign ?? null,
      minButtonHeight,
    };
  });

  expect(styles.borderCollapse, `${label}: border-collapse`).toBe('separate');
  expect(styles.borderSpacing, `${label}: 8px vertical row gap`).toBe('0px 8px');
  expect(styles.thFontSize, `${label}: thead th 14px`).toBe('14px');
  expect(styles.thFontWeight, `${label}: thead th weight 400`).toBe('400');
  expect(styles.thBg, `${label}: thead th floating white #FFFFFF`).toBe('rgb(255, 255, 255)');
  expect(styles.thPadding, `${label}: thead th 12px 16px padding`).toBe('12px 16px');
  expect(styles.thBorderLeft, `${label}: no left vertical border on th`).toBe('0px');
  expect(styles.thBorderRight, `${label}: no right vertical border on th`).toBe('0px');
  expect(styles.tdFontSize, `${label}: tbody td 16px`).toBe('16px');
  expect(styles.tdFontWeight, `${label}: tbody td weight 400`).toBe('400');
  expect(styles.tdPadding, `${label}: tbody td 14px 16px padding`).toBe('14px 16px');
  expect(styles.tdBorderLeft, `${label}: no left vertical border on td`).toBe('0px');
  expect(styles.tdBorderRight, `${label}: no right vertical border on td`).toBe('0px');
  expect(styles.trBg, `${label}: tbody tr white row`).toBe('rgb(255, 255, 255)');
  if (styles.amountTextAlign !== null) {
    expect(styles.amountTextAlign, `${label}: amount column right-aligned`).toBe('right');
  }
  if (styles.minButtonHeight !== null) {
    expect(styles.minButtonHeight, `${label}: interactive table buttons >= 44px`).toBeGreaterThanOrEqual(44);
  }
}

async function assertModalBoundaryGeometry(page: Page, width: number, height: number, consumerName: string) {
  await page.setViewportSize({ width, height });
  const dialog = page.locator('.taxpay-modal[role="dialog"]').last();
  await expect(dialog, `${consumerName} @ ${width}x${height}: modal visible`).toBeVisible();
  await page.evaluate(async () => {
    const anims = document.getAnimations ? document.getAnimations() : [];
    await Promise.allSettled(anims.map((a) => a.finished));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });

  const metrics = await dialog.evaluate((el) => {
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const closeBtn = el.querySelector('.taxpay-modal__close');
    const closeRect = closeBtn ? closeBtn.getBoundingClientRect() : null;
    return {
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      borderTopLeftRadius: cs.borderTopLeftRadius,
      borderBottomLeftRadius: cs.borderBottomLeftRadius,
      closeWidth: closeRect ? Math.round(closeRect.width) : 0,
      closeHeight: closeRect ? Math.round(closeRect.height) : 0,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      docScrollWidth: document.documentElement.scrollWidth,
    };
  });

  expect(metrics.docScrollWidth, `${consumerName} @ ${width}x${height}: no page overflow`).toBeLessThanOrEqual(width + 1);
  expect(metrics.left, `${consumerName} @ ${width}x${height}: modal not clipped left`).toBeGreaterThanOrEqual(-1);
  expect(metrics.right, `${consumerName} @ ${width}x${height}: modal not clipped right`).toBeLessThanOrEqual(width + 1);
  expect(metrics.top, `${consumerName} @ ${width}x${height}: modal not clipped top`).toBeGreaterThanOrEqual(-1);
  expect(metrics.bottom, `${consumerName} @ ${width}x${height}: modal not clipped bottom`).toBeLessThanOrEqual(height + 2);
  expect(metrics.closeWidth, `${consumerName} @ ${width}x${height}: close button >= 44px`).toBeGreaterThanOrEqual(44);
  expect(metrics.closeHeight, `${consumerName} @ ${width}x${height}: close button >= 44px`).toBeGreaterThanOrEqual(44);

  if (width <= 900) {
    // Wait for the 220ms taxpay-sheet-enter slide-up animation before measuring bottom edge.
    await expect.poll(async () => dialog.evaluate((el) => Math.abs(window.innerHeight - Math.round(el.getBoundingClientRect().bottom)))).toBeLessThanOrEqual(2);
    // Unified mobile/tablet bottom-sheet contract (<= 900px per systemAuditContracts.test.ts):
    // flush to bottom, 18px top radius, 0px bottom radius.
    expect(metrics.borderTopLeftRadius, `${consumerName} @ ${width}px: sheet top radius 18px`).toBe('18px');
    expect(metrics.borderBottomLeftRadius, `${consumerName} @ ${width}px: sheet bottom radius 0px`).toBe('0px');
  } else {
    // Centered desktop dialog contract (>= 901px): 24px all-around radius, clear vertical gap from bottom
    expect(metrics.borderTopLeftRadius, `${consumerName} @ ${width}px: dialog top radius 24px`).toBe('24px');
    expect(metrics.borderBottomLeftRadius, `${consumerName} @ ${width}px: dialog bottom radius 24px`).toBe('24px');
    expect(metrics.bottom, `${consumerName} @ ${width}px: centered dialog not flush to bottom`).toBeLessThan(height - 4);
  }
}

async function mountBeneficiaryLists(page: Page) {
  const now = '2026-11-01T00:00:00.000Z';
  const lists = [
    { id: '00000000-0000-4000-8000-000000000101', name: 'Clients', created_at: now },
  ];
  const people = [
    { id: '00000000-0000-4000-8000-000000000201', list_id: lists[0].id, tin: '123456789012', display_name: 'Shihab', tag: 'others', relationship: null, other_label: 'Neighbour', created_at: now, updated_at: now },
    { id: '00000000-0000-4000-8000-000000000202', list_id: lists[0].id, tin: '222222222222', display_name: 'User2', tag: 'clients', relationship: null, other_label: null, created_at: now, updated_at: now },
  ];
  await page.route('**/auth/v1/user', (route) => route.fulfill({
    status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'No session' }),
  }));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries', (route) => {
    const body = route.request().postDataJSON() as { action?: string; offset?: number; limit?: number };
    const demoSession = { profileId: 'user1', capability: 'A'.repeat(43), paymentSessionId: '00000000-0000-4000-8000-000000000777', language: 'en', selectedListId: null };
    const data = body.action === 'demo-login' ? demoSession
      : body.action === 'demo-settings' ? { language: 'en', selectedListId: null, paymentSessionId: demoSession.paymentSessionId }
      : body.action === 'open' ? { active: true }
      : body.action === 'lists' ? lists
      : body.action === 'people' ? people.slice(body.offset ?? 0, (body.offset ?? 0) + (body.limit ?? 500))
      : [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
  });
}

test.describe('Rev14 Priority 4 — Unified Tables across all signed-in registers', () => {
  test('desktop 1280px enforces unified table CSS across Activity, Beneficiaries, Tax Ledger (vertical AY/Date/Time), and Notifications', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'Desktop table contract runs on desktop-1280');
    await mountBeneficiaryLists(page);

    // 1. Activity / Transactions (user1)
    await page.goto('/?action=history&demoUser=user1&lang=en');
    await assertUnifiedTableComputedContract(page.getByTestId('taxpayer-transaction-table'), 'Activity Transactions');
    await assertNoPageHorizontalOverflow(page, 'Activity desktop');

    // 2. Tax Ledger + vertical AY / Date / Time stacking (P2-07)
    await page.goto('/?action=ledger&demoUser=user1&lang=en');
    const ledgerTable = page.locator('table.taxpay-unified-table').first();
    await assertUnifiedTableComputedContract(ledgerTable, 'Tax Ledger');
    const dateCellLines = await ledgerTable.locator('tbody tr').first().locator('td[data-column-key="date"]').evaluate((cell) => {
      const blocks = [...cell.querySelectorAll('p, span.block')].map((n) => ({
        text: (n.textContent || '').trim(),
        top: Math.round(n.getBoundingClientRect().top),
      })).filter((b) => b.text.length > 0);
      return blocks;
    });
    expect(dateCellLines.length, 'Ledger Date cell has stacked AY + Date + Time lines').toBeGreaterThanOrEqual(2);
    for (let i = 1; i < dateCellLines.length; i += 1) {
      expect(dateCellLines[i].top, 'Ledger AY/Date/Time lines stack vertically').toBeGreaterThan(dateCellLines[i - 1].top);
    }
    await assertNoPageHorizontalOverflow(page, 'Ledger desktop');

    // 3. Beneficiaries (user1 with mocked saved beneficiaries)
    await page.goto('/?action=beneficiaries&demoUser=user1&lang=en');
    const benTable = page.locator('table.taxpay-unified-table').first();
    await assertUnifiedTableComputedContract(benTable, 'Beneficiaries');
    await assertNoPageHorizontalOverflow(page, 'Beneficiaries desktop');

    // 4. Notifications register (mocked preview registers)
    await page.addInitScript(() => {
      sessionStorage.setItem('taxpay-taxpayer-preview-user', 'user1');
      sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify({
        profileId: 'user1',
        capability: 'A'.repeat(43),
        paymentSessionId: '00000000-0000-4000-8000-000000000099',
        selectedListId: null,
        language: 'en',
      }));
    });
    await page.route('**/functions/v1/demo-story1-taxpay/profile-history?**', async (route) => {
      const view = new URL(route.request().url()).searchParams.get('view');
      const rows = [{
        id: 'p1', transactionId: 'txn-user1-001', payer: 'user1', state: 'SIMULATED',
        createdAt: '2026-10-24T10:00:00Z', simulationOnly: true, totalMinor: 234567,
        reviewStatus: 'PENDING_OFFICER', allocations: [], events: [],
      }];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, simulationOnly: true, data: view === 'payer' ? rows : [] }),
      });
    });
    await page.route('**/functions/v1/demo-story1-taxpay/authorizations?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [{ id: 'a1', payerId: 'user1', taxpayerId: 'user2', status: 'ACTIVE', requestedAt: 1793277508000 }],
        }),
      });
    });
    await page.goto('/?action=notifications&lang=en');
    const notifTables = page.locator('table.taxpay-unified-table');
    await expect(notifTables).toHaveCount(2);
    await assertUnifiedTableComputedContract(notifTables.first(), 'Notifications Authorizations');
    await assertUnifiedTableComputedContract(notifTables.last(), 'Notifications Payment Updates');
    await assertNoPageHorizontalOverflow(page, 'Notifications desktop');
  });

  test('mobile 375px and 320px render labeled mobile cards cleanly with zero horizontal overflow across Activity, Ledger, and Beneficiaries', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile-375', 'Mobile card contract runs on mobile-375');
    await mountBeneficiaryLists(page);

    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      for (const route of ['history', 'ledger', 'beneficiaries']) {
        await page.goto(`/?action=${route}&demoUser=user1&lang=bn`);
        const cards = page.locator('.taxpay-mobile-table-cards:visible').first();
        await expect(cards, `${route} @ ${width}px BN: mobile cards visible`).toBeVisible();
        await expect(page.locator('table.taxpay-unified-table:visible'), `${route} @ ${width}px BN: desktop table hidden`).toHaveCount(0);
        await assertNoPageHorizontalOverflow(page, `${route} @ ${width}px BN`);
      }
    }
  });
});

test.describe('Rev14 Priority 2 — Mobile Dock Clearance (EN/BN/320px/<=450px) & P2-13 Private Payment Services', () => {
  test('measured --taxpay-mobile-dock-clearance prevents bottom dock from covering scrolled content in EN, wrapped BN, 320px, and short-height <=450px', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile-375', 'Mobile dock clearance runs on mobile-375');

    const matrix = [
      { lang: 'en', width: 375, height: 812, label: 'EN 375x812' },
      { lang: 'bn', width: 375, height: 812, label: 'BN 375x812' },
      { lang: 'bn', width: 320, height: 568, label: 'BN 320x568 wrapped dock' },
      { lang: 'bn', width: 375, height: 420, label: 'BN 375x420 short screen <=450px' },
    ] as const;

    for (const scenario of matrix) {
      await page.setViewportSize({ width: scenario.width, height: scenario.height });
      await page.goto(`/?action=history&demoUser=user1&lang=${scenario.lang}`);
      const dock = page.locator('nav.citizen-bottom-nav');
      await expect(dock, `${scenario.label}: bottom dock visible`).toBeVisible();
      await expect(page.locator('.taxpay-mobile-table-cards:visible').first(), `${scenario.label}: mobile cards rendered`).toBeVisible();
      await assertNoPageHorizontalOverflow(page, scenario.label);

      // Scroll to the very bottom of the page so final content sits above main#main-content padding-bottom clearance
      await page.evaluate(() => {
        const el = document.scrollingElement || document.documentElement;
        el.scrollTop = el.scrollHeight;
        window.scrollTo(0, document.documentElement.scrollHeight);
      });
      await page.waitForTimeout(150);

      const clearance = await page.evaluate(() => {
        const nav = document.querySelector('nav.citizen-bottom-nav');
        const main = document.querySelector('main#main-content');
        if (!nav || !main) return null;
        const dockRect = nav.getBoundingClientRect();
        const mainCs = getComputedStyle(main);
        const paddingBottom = parseFloat(mainCs.paddingBottom);
        const mainRect = main.getBoundingClientRect();
        const contentBottom = Math.round(mainRect.bottom - paddingBottom);
        return {
          dockHeight: Math.ceil(dockRect.height),
          dockTop: Math.round(dockRect.top),
          paddingBottom: Math.round(paddingBottom),
          contentBottom,
        };
      });

      expect(clearance, `${scenario.label}: dock and main exist`).not.toBeNull();
      expect(
        clearance!.paddingBottom,
        `${scenario.label}: main padding-bottom (${clearance!.paddingBottom}px) >= dockHeight (${clearance!.dockHeight}px) + 24px`,
      ).toBeGreaterThanOrEqual(clearance!.dockHeight + 24);
      expect(
        clearance!.contentBottom,
        `${scenario.label}: scrolled main content bottom (${clearance!.contentBottom}px) stays clear above dock top (${clearance!.dockTop}px)`,
      ).toBeLessThanOrEqual(clearance!.dockTop + 1);
    }
  });

  test('P2-13 Private PaymentServicesPage renders both service cards cleanly in EN and BN with responsive return', async ({ page }) => {
    for (const lang of ['en', 'bn'] as const) {
      await page.goto(`/?action=services&demoUser=user1&lang=${lang}`);
      const cards = page.locator('.taxpayer-service-directory__card');
      await expect(cards).toHaveCount(2);
      await expect(page.locator('.taxpayer-service-directory__card[data-payment-service="TAX_WITH_RETURN"]')).toBeVisible();
      await expect(page.locator('.taxpayer-service-directory__card[data-payment-service="OTHER_TAX"]')).toBeVisible();
      await assertNoPageHorizontalOverflow(page, `P2-13 PaymentServicesPage (${lang})`);
    }
  });
});

test.describe('Rev14 Priority 3 — Multi-Consumer Modal 649/650/651 Boundary & 320px/600px Fit', () => {
  test('verifies 649/650/651 sheet boundary and 320px/375x600 fit across PaymentServiceChoice, Activity Details, and Ledger Details modals', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'Multi-viewport boundary test runs once under desktop-1280');

    const widths = [320, 899, 900, 901];

    // Consumer 1: Pay Tax Service Choice Modal (public home -> Pay now)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?action=home-2&lang=en');
    await page.getByRole('button', { name: /Pay tax|Pay now/i }).first().click();
    for (const w of widths) {
      await assertModalBoundaryGeometry(page, w, w === 320 ? 568 : 740, 'PaymentServiceChoiceDialog');
    }
    await assertModalBoundaryGeometry(page, 375, 600, 'PaymentServiceChoiceDialog short-height');
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);

    // Consumer 2: Activity Transaction Details Modal (user1 history row click)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?action=history&demoUser=user1&lang=en');
    await page.getByTestId('taxpayer-transaction-table').locator('tbody tr').first().click();
    for (const w of widths) {
      await assertModalBoundaryGeometry(page, w, w === 320 ? 568 : 740, 'ActivityTransactionDetailsModal');
    }
    await assertModalBoundaryGeometry(page, 375, 600, 'ActivityTransactionDetailsModal short-height');
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);

    // Consumer 3: Tax Ledger Event Details Modal (user1 ledger row click)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?action=ledger&demoUser=user1&lang=en');
    await page.locator('table.taxpay-unified-table tbody tr').first().click();
    for (const w of widths) {
      await assertModalBoundaryGeometry(page, w, w === 320 ? 568 : 740, 'LedgerEventDetailsModal');
    }
    await assertModalBoundaryGeometry(page, 375, 600, 'LedgerEventDetailsModal short-height');
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);
  });

  test('verifies 649/650/651 sheet boundary and 320px/375x600 fit across TaxpayerLogin, CertificateSummary, and BeneficiaryAdd modals', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'Multi-viewport boundary test runs once under desktop-1280');

    const widths = [320, 899, 900, 901];

    // Consumer 4: Taxpayer Login Dialog (public home -> Log in)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?action=home-2&lang=en');
    await page.getByRole('button', { name: /Log in/i }).first().click();
    for (const w of widths) {
      await assertModalBoundaryGeometry(page, w, w === 320 ? 568 : 740, 'TaxpayerLoginDialog');
    }
    await assertModalBoundaryGeometry(page, 375, 600, 'TaxpayerLoginDialog short-height');
    // First Escape closes the auto-expanded User ID listbox; second Escape closes the modal (MOD05)
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);

    // Consumer 5: Beneficiaries Add Modal (user1 beneficiaries -> Add beneficiary)
    await mountBeneficiaryLists(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?action=beneficiaries&demoUser=user1&lang=en');
    await page.getByRole('button', { name: /Add beneficiary/i }).first().click();
    for (const w of widths) {
      await assertModalBoundaryGeometry(page, w, w === 320 ? 568 : 740, 'BeneficiaryAddModal');
    }
    await assertModalBoundaryGeometry(page, 375, 600, 'BeneficiaryAddModal short-height');
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);

    // Consumer 6: Certificate Summary Modal (demoUser=user2 certificates -> View summary)
    await page.route(/\/demo-story1-taxpay\/payments\?sessionId=/, async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, simulationOnly: true, data: { items: [], total: 0 } }),
      });
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?action=certificates&demoUser=user2&lang=en');
    await page.getByRole('button', { name: 'View summary', exact: true }).click();
    for (const w of widths) {
      await assertModalBoundaryGeometry(page, w, w === 320 ? 568 : 740, 'CertificateSummaryModal');
    }
    await assertModalBoundaryGeometry(page, 375, 600, 'CertificateSummaryModal short-height');
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);
  });
});

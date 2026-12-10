import { expect, test, type Locator, type Page } from '@playwright/test';

const VALID_PAYMENT_ID_1 = '11111111-1111-4111-8111-111111111111';

async function assertNoHorizontalOverflow(page: Page, context: string) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(m.scrollWidth, `${context}: overflow ${m.scrollWidth} > ${m.innerWidth}`).toBeLessThanOrEqual(m.innerWidth + 1);
}

/**
 * Full Priority 4 audit on EVERY thead th and EVERY tbody td (not .first()),
 * including 4px outer corner radii, borders, bg, right-aligned amount cells,
 * and >=44px touch targets on table and toolbar interactive controls.
 */
async function assertFullUnifiedTableContract(
  table: Locator,
  label: string,
  options: { checkToolbar?: boolean } = {},
) {
  await expect(table, `${label}: table visible`).toBeVisible();
  const audit = await table.evaluate((tbl) => {
    const cs = getComputedStyle(tbl);
    const ths = [...tbl.querySelectorAll('thead th')];
    const tds = [...tbl.querySelectorAll('tbody td')];
    const trs = [...tbl.querySelectorAll('tbody tr')];

    const badThs = ths.map((th, idx) => {
      const s = getComputedStyle(th);
      const isFirst = th.matches(':first-child');
      const isLast = th.matches(':last-child');
      return {
        idx,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        bg: s.backgroundColor,
        padding: s.padding,
        bLeft: s.borderLeftWidth,
        bRight: s.borderRightWidth,
        rTL: isFirst ? s.borderTopLeftRadius : null,
        rBL: isFirst ? s.borderBottomLeftRadius : null,
        rTR: isLast ? s.borderTopRightRadius : null,
        rBR: isLast ? s.borderBottomRightRadius : null,
      };
    }).filter((x) =>
      x.fontSize !== '14px' || x.fontWeight !== '400' ||
      x.bg !== 'rgb(243, 245, 248)' || x.padding !== '4px' ||
      x.bLeft !== '0px' || x.bRight !== '0px' ||
      (x.rTL !== null && x.rTL !== '4px') || (x.rBL !== null && x.rBL !== '4px') ||
      (x.rTR !== null && x.rTR !== '4px') || (x.rBR !== null && x.rBR !== '4px'),
    );

    const badTds = tds.map((td, idx) => {
      const s = getComputedStyle(td);
      const isFirst = td.matches(':first-child');
      const isLast = td.matches(':last-child');
      return {
        idx,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        padding: s.padding,
        bLeft: s.borderLeftWidth,
        bRight: s.borderRightWidth,
        rTL: isFirst ? s.borderTopLeftRadius : null,
        rBL: isFirst ? s.borderBottomLeftRadius : null,
        rTR: isLast ? s.borderTopRightRadius : null,
        rBR: isLast ? s.borderBottomRightRadius : null,
      };
    }).filter((x) =>
      x.fontSize !== '16px' || x.fontWeight !== '400' || x.padding !== '4px' ||
      x.bLeft !== '0px' || x.bRight !== '0px' ||
      (x.rTL !== null && x.rTL !== '4px') || (x.rBL !== null && x.rBL !== '4px') ||
      (x.rTR !== null && x.rTR !== '4px') || (x.rBR !== null && x.rBR !== '4px'),
    );

    const badTrBgs = trs.map((tr) => getComputedStyle(tr).backgroundColor)
      .filter((bg) => bg !== 'rgb(255, 255, 255)');

    const amountCells = [...tbl.querySelectorAll('tbody td[data-column-key="amount"], tbody td.text-right')];
    const badAmountAlign = amountCells
      .map((c) => getComputedStyle(c).textAlign)
      .filter((a) => a !== 'right');

    const controls = [...tbl.querySelectorAll('thead input[type="checkbox"], thead label, tbody button, tbody a[role="button"], tbody label')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 || r.height > 0;
      });
    const smallTableControls = controls
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        cls: el.className,
        w: Math.round(el.getBoundingClientRect().width),
        h: Math.round(el.getBoundingClientRect().height),
      }))
      .filter((c) => c.tag !== 'input' && c.h < 44);

    return {
      borderCollapse: cs.borderCollapse,
      borderSpacing: cs.borderSpacing,
      thCount: ths.length,
      tdCount: tds.length,
      badThs,
      badTds,
      badTrBgs,
      badAmountAlign,
      smallTableControls,
    };
  });

  expect(audit.borderCollapse, `${label}: border-collapse`).toBe('separate');
  expect(audit.borderSpacing, `${label}: border-spacing`).toBe('0px 2px');
  expect(audit.thCount, `${label}: has headers`).toBeGreaterThan(0);
  expect(audit.badThs, `${label}: all thead th match contract`).toEqual([]);
  if (audit.tdCount > 0) {
    expect(audit.badTds, `${label}: all tbody td match contract`).toEqual([]);
    expect(audit.badTrBgs, `${label}: all tbody tr white bg`).toEqual([]);
    expect(audit.badAmountAlign, `${label}: all amount cells right-aligned`).toEqual([]);
  }
  expect(audit.smallTableControls, `${label}: table controls >= 44px`).toEqual([]);

  if (options.checkToolbar !== false) {
    const smallToolbarControls = await table.evaluate((tbl) => {
      const frame = tbl.closest('.taxpay-office-register-frame, section, [data-testid="taxpay-service-record-register"]');
      if (!frame) return [];
      const toolbarControls = [...frame.querySelectorAll('.taxpay-office-register__toolbar button, .taxpay-office-register__toolbar select, .taxpay-table-toolbar button, .taxpay-table-toolbar select, .taxpay-table-toolbar summary, .taxpay-table-toolbar label.beneficiary-directory__select-all, .taxpay-record-toolbar__controls button, .taxpay-record-toolbar__controls select')]
        .filter((el) => el.getBoundingClientRect().height > 0);
      return toolbarControls
        .map((el) => ({ text: (el.textContent || '').trim().slice(0, 30), h: Math.round(el.getBoundingClientRect().height) }))
        .filter((c) => c.h < 44);
    });
    expect(smallToolbarControls, `${label}: toolbar controls >= 44px`).toEqual([]);
  }
}

async function assertModalBoundariesEscapeFocus(
  page: Page,
  consumerName: string,
  triggerOpener: () => Promise<void>,
  options: { paymentStage?: boolean; walkInExit?: boolean; widths?: readonly number[] } = {},
) {
  const widths = options.widths ?? [320, 649, 650, 651];
  await page.setViewportSize({ width: 1280, height: 800 });
  await triggerOpener();
  const dialog = page.locator('.taxpay-modal[role="dialog"]').last();
  await expect(dialog, `${consumerName}: modal opens`).toBeVisible();

  for (const w of widths) {
    const h = w === 320 ? 568 : 740;
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(async () => {
      const anims = document.getAnimations ? document.getAnimations() : [];
      await Promise.allSettled(anims.map((a) => a.finished));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    const m = await dialog.evaluate((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const closeBtn = el.querySelector('.taxpay-modal__close');
      const backBtn = el.querySelector('.taxpay-modal__back');
      const closeRect = closeBtn ? closeBtn.getBoundingClientRect() : null;
      const backRect = backBtn ? backBtn.getBoundingClientRect() : null;
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        tl: cs.borderTopLeftRadius,
        tr: cs.borderTopRightRadius,
        bl: cs.borderBottomLeftRadius,
        br: cs.borderBottomRightRadius,
        closeW: closeRect ? Math.round(closeRect.width) : 0,
        closeH: closeRect ? Math.round(closeRect.height) : 0,
        backH: backRect ? Math.round(backRect.height) : null,
        scrollWidth: document.documentElement.scrollWidth,
        isPaymentStage: el.getAttribute('data-payment-stage') === 'true',
      };
    });
    expect(m.scrollWidth, `${consumerName} @ ${w}x${h}: no horizontal overflow`).toBeLessThanOrEqual(w + 1);
    expect(m.left, `${consumerName} @ ${w}x${h}: left >= 0`).toBeGreaterThanOrEqual(-1);
    expect(m.right, `${consumerName} @ ${w}x${h}: right <= ${w}`).toBeLessThanOrEqual(w + 1);
    expect(m.top, `${consumerName} @ ${w}x${h}: top >= 0`).toBeGreaterThanOrEqual(-1);
    expect(m.bottom, `${consumerName} @ ${w}x${h}: bottom <= ${h}`).toBeLessThanOrEqual(h + 2);
    expect(m.closeW, `${consumerName} @ ${w}x${h}: close >= 44px`).toBeGreaterThanOrEqual(44);
    expect(m.closeH, `${consumerName} @ ${w}x${h}: close >= 44px`).toBeGreaterThanOrEqual(44);
    if (m.backH !== null) {
      expect(m.backH, `${consumerName} @ ${w}x${h}: back >= 44px`).toBeGreaterThanOrEqual(44);
    }
    if (w <= 650) {
      expect(Math.abs(h - m.bottom), `${consumerName} @ ${w}: flush to bottom`).toBeLessThanOrEqual(2);
      if (options.paymentStage || m.isPaymentStage) {
        // Payment-stage steppers retain 100dvh full-screen mobile chrome (0px radius)
        expect(m.tl, `${consumerName} @ ${w}: payment-stage 0px TL`).toBe('0px');
        expect(m.bl, `${consumerName} @ ${w}: payment-stage 0px BL`).toBe('0px');
      } else {
        expect(m.tl, `${consumerName} @ ${w}: sheet 18px TL`).toBe('18px');
        expect(m.tr, `${consumerName} @ ${w}: sheet 18px TR`).toBe('18px');
        expect(m.bl, `${consumerName} @ ${w}: sheet 0px BL`).toBe('0px');
        expect(m.br, `${consumerName} @ ${w}: sheet 0px BR`).toBe('0px');
      }
    } else {
      expect(m.tl, `${consumerName} @ ${w}: desktop 24px TL`).toBe('24px');
      expect(m.bl, `${consumerName} @ ${w}: desktop 24px BL`).toBe('24px');
      expect(m.bottom, `${consumerName} @ ${w}: centered dialog`).toBeLessThan(h - 4);
    }
  }

  // Short-height 375x600 check
  await page.setViewportSize({ width: 375, height: 600 });
  await page.waitForTimeout(60);
  const shortRect = await dialog.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
  });
  expect(shortRect.top, `${consumerName} @ 375x600: top`).toBeGreaterThanOrEqual(-1);
  expect(shortRect.bottom, `${consumerName} @ 375x600: bottom`).toBeLessThanOrEqual(602);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press('Escape');
  if (options.walkInExit) {
    const exitOverlay = page.getByTestId('walkin-payment-exit-overlay');
    await expect(exitOverlay, `${consumerName}: opens walk-in discard prompt on Escape`).toBeVisible();
    await exitOverlay.getByRole('button', { name: /Discard/i }).click();
  }
  await expect(page.locator('.taxpay-modal[role="dialog"]'), `${consumerName}: closes on Escape`).toHaveCount(0);
  const bodyOverflow = await page.evaluate(() => getComputedStyle(document.body).overflowY);
  expect(bodyOverflow, `${consumerName}: body scroll lock cleared`).not.toBe('hidden');
}

test.describe('Rev15 Priority 2 — Mobile Dock Clearance (6 routes x 4 viewports), P2-12 (#taxpayer-preview-language) & ReceivedPayments', () => {
  test('mobile bottom dock clearance holds across all 6 primary routes in EN, BN, 320px wrapped, and 375x420 short viewports', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile-375', 'Mobile dock clearance matrix runs on mobile-375');
    test.setTimeout(90_000);

    await page.goto('/?action=history&demoUser=user1&lang=en');
    const hasSafeAreaCss = await page.evaluate(() => {
      for (const sheet of [...document.styleSheets]) {
        try {
          const rules = [...sheet.cssRules];
          for (const r of rules) {
            if (r.cssText && r.cssText.includes('safe-area-inset-bottom') && r.cssText.includes('--taxpay-mobile-dock-clearance')) {
              return true;
            }
          }
        } catch { /* cross-origin stylesheet skipped */ }
      }
      return false;
    });
    expect(hasSafeAreaCss, 'CSS includes --taxpay-mobile-dock-clearance with env(safe-area-inset-bottom)').toBe(true);

    const routes = ['taxpayer_home', 'history', 'ledger', 'beneficiaries', 'certificates', 'services'] as const;
    const viewports = [
      { lang: 'en', width: 375, height: 812, label: 'EN 375x812' },
      { lang: 'bn', width: 375, height: 812, label: 'BN 375x812' },
      { lang: 'bn', width: 320, height: 568, label: 'BN 320x568 wrapped' },
      { lang: 'bn', width: 375, height: 420, label: 'BN 375x420 <=450px' },
    ] as const;

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of routes) {
        await page.goto(`/?action=${route}&demoUser=user1&lang=${vp.lang}`);
        const dock = page.locator('nav.citizen-bottom-nav');
        await expect(dock, `${route} ${vp.label}: dock visible`).toBeVisible();
        await page.waitForLoadState('networkidle').catch(() => undefined);
        await page.waitForTimeout(120);
        await assertNoHorizontalOverflow(page, `${route} ${vp.label}`);

        await page.evaluate(() => {
          const el = document.scrollingElement || document.documentElement;
          el.scrollTop = el.scrollHeight;
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
        });
        await page.waitForTimeout(120);
        await page.evaluate(() => {
          const el = document.scrollingElement || document.documentElement;
          el.scrollTop = el.scrollHeight;
        });
        await page.waitForTimeout(60);

        const metrics = await page.evaluate(() => {
          const nav = document.querySelector('nav.citizen-bottom-nav');
          const main = document.querySelector('main#main-content');
          if (!nav || !main) return null;
          const dockRect = nav.getBoundingClientRect();
          const mainCs = getComputedStyle(main);
          const paddingBottom = parseFloat(mainCs.paddingBottom);
          const mainRect = main.getBoundingClientRect();
          const contentBottom = Math.round(mainRect.bottom - paddingBottom);
          const controls = [...main.querySelectorAll('button, a[href], select, input, footer')]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
            });
          const maxControlBottom = controls.length
            ? Math.max(...controls.map((el) => Math.round(el.getBoundingClientRect().bottom)))
            : 0;
          return {
            dockHeight: Math.ceil(dockRect.height),
            dockTop: Math.round(dockRect.top),
            paddingBottom: Math.round(paddingBottom),
            contentBottom,
            maxControlBottom,
          };
        });
        expect(metrics).not.toBeNull();
        expect(
          metrics!.paddingBottom,
          `${route} ${vp.label}: paddingBottom (${metrics!.paddingBottom}) >= dockHeight (${metrics!.dockHeight}) + 24`,
        ).toBeGreaterThanOrEqual(metrics!.dockHeight + 24);
        expect(
          metrics!.contentBottom,
          `${route} ${vp.label}: contentBottom (${metrics!.contentBottom}) <= dockTop (${metrics!.dockTop})`,
        ).toBeLessThanOrEqual(metrics!.dockTop + 2);
        expect(
          metrics!.maxControlBottom,
          `${route} ${vp.label}: last control bottom (${metrics!.maxControlBottom}) <= dockTop (${metrics!.dockTop})`,
        ).toBeLessThanOrEqual(metrics!.dockTop + 2);
      }
    }
  });

  test('P2-12 user1 #taxpayer-preview-language persists across services and account_profile + ReceivedPayments & PaymentDetailView', async ({ page }) => {
    await page.goto('/?action=account_settings&demoUser=user1&lang=en');
    const select = page.locator('#taxpayer-preview-language');
    await expect(select).toBeVisible();
    await select.selectOption('bn');
    await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang', 'bn');

    // Navigate via SPA control so language state persists across views
    await page.getByRole('button', { name: 'প্রোফাইল দেখুন' }).click();
    await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang', 'bn');
    await expect(page.getByTestId('user1-taxpayer-profile')).toBeVisible();

    // P2-13 Private services link preserves language & route without overflow
    const servicesBtn = page.getByRole('button', { name: /সেবাসমূহ|Services/i }).first();
    if (await servicesBtn.isVisible().catch(() => false)) {
      await servicesBtn.click();
      await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang', 'bn');
    }
    await assertNoHorizontalOverflow(page, 'User1 BN services');

    // Received payments tab (?action=history&activityView=received&demoUser=user1)
    await page.goto('/?action=history&activityView=received&demoUser=user1&lang=en');
    await expect(page.locator('main#main-content')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Received payments view');

    // PaymentDetailView modal shell renders cleanly on deep link and closes on Escape
    await page.goto(`/?action=payment_details&transactionId=${VALID_PAYMENT_ID_1}&returnTo=history&demoUser=user1&lang=en`);
    const receiptModal = page.locator('.taxpay-modal.receipt-modal[role="dialog"]').last();
    await expect(receiptModal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);
  });
});

test.describe('Rev15 Priority 3 & 4 — Public/Preview Modals, GiftTax/WalkIn/Draft Exit Overlays & EventBasedTaxLedger', () => {
  test('PublicServiceModal#modal-1/#modal-2, GiftTaxEntryModal#modal-1 + WalkInDiscardConfirmation, and PaymentServiceChoiceDialog payment-draft-exit-overlay', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'Multi-viewport boundary sweeps run under desktop-1280');
    test.setTimeout(90_000);

    // 1. PublicServiceModal#modal-2 (Verify receipt dialog via ?action=verify)
    await assertModalBoundariesEscapeFocus(page, 'PublicServiceModal#modal-2 (Status)', async () => {
      await page.goto('/?action=verify&lang=en');
    });

    // 2. PublicServiceModal#modal-1 (Other tax chooser via signed-out Walk-in payment entry)
    await assertModalBoundariesEscapeFocus(page, 'PublicServiceModal#modal-1 (OtherTax)', async () => {
      await page.goto('/?action=home-2&lang=en');
      await page.getByRole('button', { name: 'Other Tax', exact: true }).click();
      await page.getByRole('button', { name: /Walk-in payment/i }).click();
    });

    // 3. GiftTaxEntryModal#modal-1 (payment-stage stepper mobile/desktop boundaries + WalkInDiscardConfirmation)
    await assertModalBoundariesEscapeFocus(
      page,
      'GiftTaxEntryModal#modal-1',
      async () => {
        await page.goto('/?action=home-2&lang=en');
        await page.getByRole('button', { name: 'Other Tax', exact: true }).click();
        await page.getByRole('button', { name: /Walk-in payment/i }).click();
        await page.getByRole('button', { name: /Gift tax/i }).click();
      },
      { paymentStage: true, walkInExit: true },
    );

    // Trigger WalkInDiscardConfirmation by dirtying GiftTax donor TIN input
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?action=home-2&lang=en');
    await page.getByRole('button', { name: 'Other Tax', exact: true }).click();
    await page.getByRole('button', { name: /Walk-in payment/i }).click();
    await page.getByRole('button', { name: /Gift tax/i }).click();
    const giftDialog = page.locator('.taxpay-modal[role="dialog"]').last();
    await expect(giftDialog).toBeVisible();
    await giftDialog.locator('input').first().fill('577935451798');
    await giftDialog.locator('.taxpay-modal__close').click();
    const walkinOverlay = page.getByTestId('walkin-payment-exit-overlay');
    await expect(walkinOverlay).toBeVisible();
    await walkinOverlay.getByRole('button', { name: 'Keep editing' }).click();
    await expect(walkinOverlay).toHaveCount(0);
    await expect(giftDialog).toBeVisible();
    await giftDialog.locator('.taxpay-modal__close').click();
    await expect(walkinOverlay).toBeVisible();
    await walkinOverlay.getByRole('button', { name: /Discard/i }).click();
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);

    // 4. PaymentServiceChoiceDialog walk-in payment-exit-overlay (WalkInDiscardConfirmation)
    await page.goto('/?action=home-2&lang=en');
    await page.getByRole('button', { name: 'Pay income tax', exact: true }).click();
    await page.getByRole('button', { name: /Walk-in payment/i }).click();
    const payModal = page.locator('.taxpay-modal[role="dialog"]').last();
    await expect(payModal).toBeVisible();
    await expect(payModal.locator('.taxpay-modal__step-count')).toBeVisible();
    await payModal.locator('.taxpay-modal__close').click();
    const walkinPayExit = page.getByTestId('walkin-payment-exit-overlay');
    await expect(walkinPayExit).toBeVisible();
    for (const btnName of ['Keep editing', 'Discard tax payment']) {
      const btn = walkinPayExit.getByRole('button', { name: btnName });
      await expect(btn).toBeVisible();
      const box = await btn.boundingBox();
      expect(Math.round(box!.height), `${btnName} >= 44px`).toBeGreaterThanOrEqual(44);
    }
    await walkinPayExit.getByRole('button', { name: 'Keep editing' }).click();
    await expect(walkinPayExit).toHaveCount(0);
    await expect(payModal).toBeVisible();
    await payModal.locator('.taxpay-modal__close').click();
    await walkinPayExit.getByRole('button', { name: 'Discard tax payment' }).click();
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);
  });

  test('EventBasedTaxLedger All & Payment lifecycle tabs full-cell table audit + #modal-1 boundaries & Escape', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'Desktop full-cell table audit runs on desktop-1280');

    await page.goto('/?action=ledger&demoUser=user1&lang=en');
    const eventsTable = page.getByTestId('event-ledger-table');
    await assertFullUnifiedTableContract(eventsTable, 'EventBasedTaxLedger All');

    await page.getByRole('button', { name: 'Payment lifecycle' }).click();
    await assertFullUnifiedTableContract(eventsTable, 'EventBasedTaxLedger Payment lifecycle');

    await page.getByRole('button', { name: 'All', exact: true }).click();
    await assertModalBoundariesEscapeFocus(page, 'EventBasedTaxLedger#modal-1', async () => {
      await eventsTable.locator('tbody tr').first().click();
    });
  });
});

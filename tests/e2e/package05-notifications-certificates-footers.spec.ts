import { expect, test, type Locator } from '@playwright/test';

const capability = 'B'.repeat(43);
const paymentSessionId = '00000000-0000-4000-8000-000000004455';
const createdAt = '2026-11-25T10:30:00Z';

function buildMultiCardFixture() {
  const items = [];
  // SQL notice pages are strictly ascending by createdAt, paymentId, eventId;
  // groupReceivedPaymentNotificationCards then sorts cards descending by createdAt.
  // Card 5..2 (earliest to 2nd newest; Card 2 uses ADVANCE_TAX so certificate endpoint returns 404 -> unavailable certificate state)
  for (let i = 5; i >= 2; i--) {
    const payId = `00000000-0000-4000-8000-00000000700${i}`;
    const day = 26 - i; // i=5 -> 21, i=4 -> 22, i=3 -> 23, i=2 -> 24
    items.push({
      eventId: `${payId}:allocation:1`,
      paymentId: payId,
      allocationId: `alloc-700${i}-1`,
      recipientTin: null,
      serviceCode: i === 2 ? 'ADVANCE_TAX' : 'GIFT_TAX',
      headId: i === 2 ? '121' : 'GIFT',
      assessmentYear: '2026-27',
      amountMinor: i * 10000,
      receiptReference: `REF-700${i}`,
      createdAt: `2026-11-${day}T09:15:00Z`,
      payerName: `Facilitator ${i}`,
      paymentStatus: 'SIMULATED_SUCCESS',
      isRead: false,
      acknowledgedAt: null,
    });
  }
  // Card 1 (newest: 2026-11-25): Multi-allocation (2 rows) with GIFT_TAX so sample certificate is available locally
  const pay1 = '00000000-0000-4000-8000-000000007001';
  items.push(
    {
      eventId: `${pay1}:allocation:1`,
      paymentId: pay1,
      allocationId: 'alloc-7001-1',
      recipientTin: null,
      serviceCode: 'GIFT_TAX',
      headId: 'GIFT',
      assessmentYear: '2026-27',
      amountMinor: 15000,
      receiptReference: 'REF-7001',
      createdAt: '2026-11-25T10:30:00Z',
      payerName: 'Farhana Rahman',
      paymentStatus: 'SIMULATED_SUCCESS',
      isRead: false,
      acknowledgedAt: null,
    },
    {
      eventId: `${pay1}:allocation:2`,
      paymentId: pay1,
      allocationId: 'alloc-7001-2',
      recipientTin: null,
      serviceCode: 'GIFT_TAX',
      headId: 'GIFT',
      assessmentYear: '2025-26',
      amountMinor: 25000,
      receiptReference: 'REF-7001',
      createdAt: '2026-11-25T10:30:00Z',
      payerName: 'Farhana Rahman',
      paymentStatus: 'SIMULATED_SUCCESS',
      isRead: false,
      acknowledgedAt: null,
    }
  );
  return items;
}

async function assertUnifiedHorizontalFooter(footerRow: Locator, expectedCount: number, isMobile: boolean) {
  await expect(footerRow).toBeVisible();
  const buttons = footerRow.locator('button:visible');
  await expect(buttons).toHaveCount(expectedCount);

  const metrics = await footerRow.evaluate((row, mobile) => {
    const rowRect = row.getBoundingClientRect();
    const style = window.getComputedStyle(row);
    const btns = Array.from(row.querySelectorAll<HTMLButtonElement>('button')).filter(
      b => b.getClientRects().length > 0
    );
    const rects = btns.map(b => {
      const r = b.getBoundingClientRect();
      const bStyle = window.getComputedStyle(b);
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        fontSize: parseFloat(bStyle.fontSize),
        isPrimary: b.classList.contains('receipt-view__action--primary'),
        isIconMobile: b.classList.contains('receipt-view__action--icon-mobile'),
        title: b.getAttribute('title') || '',
        text: (b.textContent || '').trim(),
      };
    });
    return {
      flexWrap: style.flexWrap,
      justifyContent: style.justifyContent,
      scrollWidth: row.scrollWidth,
      clientWidth: row.clientWidth,
      rowLeft: rowRect.left,
      rowRight: rowRect.right,
      viewportWidth: window.innerWidth,
      rects,
      mobile,
    };
  }, isMobile);

  expect(metrics.flexWrap).toBe('nowrap');
  expect(metrics.justifyContent).toBe('flex-end');
  expect(metrics.scrollWidth - metrics.clientWidth).toBeLessThanOrEqual(2);

  // At most one primary action, always rightmost
  const primaries = metrics.rects.filter(r => r.isPrimary);
  expect(primaries.length).toBeLessThanOrEqual(1);
  if (primaries.length === 1) {
    expect(metrics.rects[metrics.rects.length - 1].isPrimary).toBe(true);
  }

  for (let i = 0; i < metrics.rects.length; i++) {
    const r = metrics.rects[i];
    expect(r.fontSize).toBeGreaterThanOrEqual(14);
    expect(r.height).toBeGreaterThanOrEqual(43.5);
    expect(r.width).toBeGreaterThanOrEqual(43.5);
    expect(r.left).toBeGreaterThanOrEqual(-1);
    expect(r.right).toBeLessThanOrEqual(metrics.viewportWidth + 1.5);
    expect(r.right).toBeLessThanOrEqual(metrics.rowRight + 1.5);
    if (isMobile && r.isIconMobile) {
      // Icon-only secondary button on mobile has localized tooltip and ~44px width
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.width).toBeLessThanOrEqual(48);
    }
    if (i > 0) {
      const prev = metrics.rects[i - 1];
      // Single horizontal non-wrapping row: all buttons share vertical alignment and strictly increase left-to-right with ~4-8px gap
      expect(Math.abs(r.top - prev.top)).toBeLessThan(12);
      const gap = r.left - prev.right;
      expect(gap).toBeGreaterThanOrEqual(isMobile ? 3.5 : 5.5);
      expect(gap).toBeLessThanOrEqual(12);
    }
  }
}

for (const language of ['en', 'bn'] as const) {
  test(`Package 05 (F01–F06 & Unified Responsive Footer): feed failure/retry, right-aligned card actions, notification certificate, multi-allocation picker Continue & submission, unavailable certificate, single register detail footer, and ordinary certificate modal (${language})`, async ({
    page,
  }, info) => {
    test.skip(
      process.env.VITE_RECIPIENT_NOTICE_FEED_ENABLED !== 'true',
      'Requires recipient notice feed flag.'
    );
    test.slow();
    const bn = language === 'bn';
    const tr = (en: string, bangla: string) => (bn ? bangla : en);
    const isMobile = info.project.name.startsWith('mobile');
    const independentReadState = process.env.VITE_RECEIVED_NOTICE_STATE_ENABLED === 'true';

    const settings = {
      profileId: 'user2',
      capability,
      paymentSessionId,
      language,
      selectedListId: null,
    };

    let failFeed = true;
    const notices = buildMultiCardFixture();
    const savedReports: Array<Record<string, unknown>> = [];

    await page.addInitScript(s => {
      if (!sessionStorage.getItem('pkg05-session-init')) {
        sessionStorage.setItem('pkg05-session-init', '1');
        sessionStorage.setItem('taxpay-taxpayer-preview-user', s.profileId);
        sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify(s));
      }
    }, settings);

    await page.route('**/auth/v1/user', route => route.fulfill({ status: 401, json: {} }));
    await page.route('**/functions/v1/taxpay-guest-beneficiaries', async route => {
      const input = route.request().postDataJSON() as Record<string, unknown>;
      const send = (data: unknown) => route.fulfill({ json: { success: true, data } });
      if (input.action === 'demo-settings' || input.action === 'demo-login') return send(settings);
      if (input.action === 'received-payment-certificate') {
        return send(null);
      }
      if (input.action === 'received-notices-ack') {
        const target = notices.find(n => n.eventId === input.eventId);
        if (target) {
          target.isRead = true;
          target.acknowledgedAt = createdAt;
        }
        return send({ eventId: input.eventId, isRead: true, acknowledgedAt: createdAt });
      }
      if (input.action === 'received-notices-list' || input.action === 'received-notices-unread') {
        if (failFeed) {
          return route.fulfill({ status: 503, json: { success: false } });
        }
        return send({
          items: notices,
          total: notices.length,
          offset: 0,
          limit: 100,
          hasMore: false,
        });
      }
      if (['lists', 'people', 'payment-draft-list'].includes(String(input.action))) return send([]);
      if (input.action === 'open') return send({ active: true });
      return route.fulfill({ status: 404, json: { success: false } });
    });

    await page.route('**/functions/v1/demo-story1-taxpay/**', async route => {
      const url = new URL(route.request().url());
      const send = (data: unknown) =>
        route.fulfill({ json: { success: true, simulationOnly: true, data } });
      if (url.pathname.endsWith('/corrections/notices')) {
        return send({ items: [], unreadCount: 0 });
      }
      if (url.pathname.endsWith('/corrections')) {
        if (route.request().method() === 'POST') {
          const body = route.request().postDataJSON() as Record<string, unknown>;
          const eventId = String(body.eventId || '');
          const matchedNotice = notices.find(n => n.eventId === eventId);
          const created = {
            id: '00000000-0000-4000-8000-000000009911',
            paymentId: matchedNotice?.paymentId ?? '00000000-0000-4000-8000-000000007001',
            originalReference: matchedNotice?.receiptReference ?? 'REF-7001',
            allocationId: matchedNotice?.allocationId ?? 'alloc-7001-2',
            allocationIndex: 1,
            caseKind: 'UNSOLICITED_PAYMENT_REPORT',
            recipientEventId: eventId,
            paymentCompleted: true,
            currentAY: matchedNotice?.assessmentYear ?? '2025-26',
            proposedAY: matchedNotice?.assessmentYear ?? '2025-26',
            currentCircle: '',
            proposedCircle: '',
            currentHeadCode: matchedNotice?.headId ?? 'GIFT',
            proposedHeadCode: matchedNotice?.headId ?? 'GIFT',
            reason: String(body.reason || ''),
            createdAt,
            status: 'RECORDED',
            officeSyncState: 'ACKNOWLEDGED',
            reviewState: 'PENDING_OFFICER',
          };
          savedReports.push(created);
          return send(created);
        }
        return send(savedReports);
      }
      if (url.pathname.endsWith('/profile-history') || url.pathname.endsWith('/authorizations')) {
        return send([]);
      }
      return route.fulfill({ status: 404, json: { success: false } });
    });

    // 1. F05: Initial feed retrieval failure does NOT silently become verified empty or open an empty popup;
    // it surfaces a non-intrusive accessible retry banner.
    await page.goto(`/?action=taxpayer_home&lang=${language}`);
    const feedErrorBanner = page.getByTestId('received-payment-feed-error');
    await expect(feedErrorBanner).toBeVisible();
    await expect(feedErrorBanner).toContainText(
      tr('Could not load received payment notices.', 'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি লোড করা যায়নি।')
    );
    await expect(page.getByTestId('received-payment-card-list')).toHaveCount(0);

    // Recover via accessible Retry button
    failFeed = false;
    await feedErrorBanner.getByRole('button', { name: tr('Retry', 'আবার চেষ্টা করুন'), exact: true }).click();
    await expect(feedErrorBanner).toHaveCount(0);

    // 2. F01: ReceivedPaymentCardsModal opens with 5 compact cards, no bottom Close button,
    // and right-aligned card actions (Report payment secondary left of View certificate primary, fontSize >= 14).
    const cardList = page.getByTestId('received-payment-card-list');
    await expect(cardList).toBeVisible();
    const cards = cardList.getByTestId('received-payment-card');
    await expect(cards).toHaveCount(5);

    const cardsModal = page.getByRole('dialog').filter({ has: cardList });
    await expect(cardsModal.locator('.taxpay-modal__footer')).toHaveCount(0);

    const firstCard = cards.first();
    const cardActionMetrics = await firstCard.locator('.received-payment-card__actions').evaluate(row => {
      const style = window.getComputedStyle(row);
      const btns = Array.from(row.querySelectorAll('button'));
      const [reportBtn, viewBtn] = btns.map(b => b.getBoundingClientRect());
      const minFontSize = Math.min(...btns.map(b => parseFloat(window.getComputedStyle(b).fontSize)));
      return {
        justifyContent: style.justifyContent,
        flexWrap: style.flexWrap,
        gap: viewBtn.left - reportBtn.right,
        sameRow: Math.abs(viewBtn.top - reportBtn.top) < 6,
        rightAligned: row.getBoundingClientRect().right - viewBtn.right <= 2,
        minFontSize,
      };
    });
    expect(cardActionMetrics.justifyContent).toBe('flex-end');
    expect(cardActionMetrics.flexWrap).toBe('nowrap');
    expect(cardActionMetrics.sameRow).toBe(true);
    expect(cardActionMetrics.gap).toBeGreaterThanOrEqual(6);
    expect(cardActionMetrics.gap).toBeLessThanOrEqual(10);
    expect(cardActionMetrics.rightAligned).toBe(true);
    expect(cardActionMetrics.minFontSize).toBeGreaterThanOrEqual(14);

    // On desktop (1280x800), verify at least 4 cards are visible within the modal body viewport without scrolling
    if (!isMobile) {
      const visibleCardCount = await cardsModal.locator('.taxpay-modal__body').evaluate(body => {
        const bodyRect = body.getBoundingClientRect();
        const cardEls = Array.from(body.querySelectorAll('[data-testid="received-payment-card"]'));
        return cardEls.filter(el => {
          const r = el.getBoundingClientRect();
          return r.top >= bodyRect.top - 2 && r.bottom <= bodyRect.bottom + 24;
        }).length;
      });
      expect(visibleCardCount).toBeGreaterThanOrEqual(4);
    }

    // 3. F02: Open notification certificate on Card 1 -> unified horizontal footer (contract count = 3):
    // Report payment + Download secondary left of Apply for correction primary; no Print or Pay again.
    await firstCard.getByRole('button', { name: tr('View certificate', 'সনদ দেখুন'), exact: true }).click();
    const certDialog = page.getByRole('dialog').filter({ has: page.getByTestId('payment-certificate-document') });
    await expect(certDialog).toBeVisible();
    await expect(certDialog.getByRole('button', { name: tr('Print certificate', 'সনদ প্রিন্ট'), exact: true })).toHaveCount(0);
    await expect(certDialog.getByRole('button', { name: tr('Pay again', 'আবার পরিশোধ'), exact: true })).toHaveCount(0);

    const certFooterRow = certDialog.locator('.taxpay-modal__footer .receipt-view__actions--notification');
    await assertUnifiedHorizontalFooter(certFooterRow, 3, isMobile);

    // Return to card list via Back button and verify focus returns to Card 1 View certificate
    await certDialog.getByRole('button', { name: tr('Back', 'ফিরে যান'), exact: true }).click();
    await expect(firstCard.getByRole('button', { name: tr('View certificate', 'সনদ দেখুন'), exact: true })).toBeFocused();

    // 4. F04: Multi-allocation picker (Card 1 has 2 rows) -> Cancel secondary left of Continue primary (contract count = 2)
    await firstCard.getByRole('button', { name: tr('Report payment', 'পেমেন্ট রিপোর্ট করুন'), exact: true }).click();
    const picker = page.getByTestId('received-payment-case-target');
    await expect(picker).toBeVisible();
    const pickerDialog = page.getByRole('dialog').filter({ has: picker });
    const pickerFooterRow = pickerDialog.locator('.taxpay-modal__footer .receipt-view__actions--unified');
    await assertUnifiedHorizontalFooter(pickerFooterRow, 2, isMobile);
    const continueBtn = pickerFooterRow.getByRole('button', { name: tr('Continue', 'চালিয়ে যান'), exact: true });
    await expect(continueBtn).toBeDisabled();
    await picker.locator('input[type="radio"]').first().check();
    await expect(continueBtn).toBeEnabled();
    await pickerFooterRow.getByRole('button', { name: tr('Cancel', 'বাতিল করুন'), exact: true }).click();
    await expect(picker).toHaveCount(0);
    await expect(firstCard.getByRole('button', { name: tr('Report payment', 'পেমেন্ট রিপোর্ট করুন'), exact: true })).toBeFocused();

    // 5. F04: Unavailable certificate state (Card 2 is ADVANCE_TAX -> 404) -> Report payment secondary left of Apply for correction primary (contract count = 2), no unverified export
    const secondCard = cards.nth(1);
    await secondCard.getByRole('button', { name: tr('View certificate', 'সনদ দেখুন'), exact: true }).click();
    const unavailableView = page.getByTestId('received-payment-certificate-unavailable');
    await expect(unavailableView).toBeVisible();
    const unavailableDialog = page.getByRole('dialog').filter({ has: unavailableView });
    await expect(unavailableDialog.getByRole('button', { name: tr('Download', 'ডাউনলোড'), exact: true })).toHaveCount(0);
    const unavailableFooterRow = unavailableDialog.locator('.taxpay-modal__footer .receipt-view__actions--unified');
    await assertUnifiedHorizontalFooter(unavailableFooterRow, 2, isMobile);
    await unavailableDialog.getByRole('button', { name: tr('Back', 'ফিরে যান'), exact: true }).click();

    // 6. F04 + F06: Multi-allocation picker Continue -> Report payment modal -> actual report submission
    await firstCard.getByRole('button', { name: tr('Report payment', 'পেমেন্ট রিপোর্ট করুন'), exact: true }).click();
    await expect(picker).toBeVisible();
    await picker.locator('input[type="radio"]').nth(1).check();
    await pickerFooterRow.getByRole('button', { name: tr('Continue', 'চালিয়ে যান'), exact: true }).click();

    const reportDialog = page.getByRole('dialog', { name: tr('Report payment', 'পেমেন্ট রিপোর্ট করুন'), exact: true });
    await expect(reportDialog).toBeVisible();
    await expect(reportDialog).toContainText('2025-26');
    const reportFooterRow = reportDialog.locator('.taxpay-modal__footer .receipt-view__actions--unified');
    await assertUnifiedHorizontalFooter(reportFooterRow, 2, isMobile);

    await reportDialog.getByRole('combobox').selectOption({ index: 1 });
    await reportFooterRow.getByRole('button', { name: tr('Submit report', 'রিপোর্ট জমা দিন'), exact: true }).click();
    await expect(reportDialog).toContainText('00000000-0000-4000-8000-000000009911');
    // After ACKNOWLEDGED report submission, only Close remains in the unified footer (contract count = 1)
    await assertUnifiedHorizontalFooter(reportFooterRow, 1, isMobile);
    await reportFooterRow.getByRole('button', { name: tr('Close', 'বন্ধ করুন'), exact: true }).click();
    await expect(reportDialog).toHaveCount(0);

    // 7. F03: ReceivedPaymentNoticeRegister Payment details modal -> single footer owner, independent contract count (5 with readToggle, 4 in legacy ACK mode), and 320px viewport check on mobile
    await page.goto(`/?action=history&activityView=received&lang=${language}`);
    const reopenedCardsModal = page.getByRole('dialog').filter({ has: page.getByTestId('received-payment-card-list') });
    await expect(reopenedCardsModal).toBeVisible();
    await reopenedCardsModal.getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();
    await expect(reopenedCardsModal).toHaveCount(0);

    const register = page.getByTestId('recipient-activity-payments');
    await expect(register).toBeVisible();
    const giftRow = register
      .locator('tbody tr[data-clickable-row="true"]:visible, li.taxpay-mobile-table-card[role="button"]:visible')
      .filter({ hasText: 'REF-7001' })
      .first();
    await giftRow.click();

    const detailModal = page.getByRole('dialog', { name: tr('Payment details', 'পেমেন্টের বিস্তারিত') });
    await expect(detailModal).toBeVisible();
    await expect(detailModal.getByTestId('payment-certificate-document')).toBeVisible();

    // Verify strictly ONE action row inside the modal footer and zero redundant footer Close button
    await expect(detailModal.locator('.taxpay-modal__footer .receipt-view__actions')).toHaveCount(1);
    await expect(detailModal.locator('.taxpay-modal__footer').getByRole('button', { name: tr('Close', 'বন্ধ করুন'), exact: true })).toHaveCount(0);

    const registerFooterRow = detailModal.locator('.taxpay-modal__footer .receipt-view__actions--register');
    const expectedEligibleRegisterButtons = independentReadState ? 5 : 4;
    await assertUnifiedHorizontalFooter(registerFooterRow, expectedEligibleRegisterButtons, isMobile);

    if (isMobile) {
      const originalViewport = page.viewportSize() ?? { width: 390, height: 844 };
      await page.setViewportSize({ width: 320, height: 720 });
      await assertUnifiedHorizontalFooter(registerFooterRow, expectedEligibleRegisterButtons, true);
      await page.setViewportSize(originalViewport);
    }

    await expect(
      registerFooterRow.getByRole('button', { name: tr('Report payment', 'পেমেন্ট রিপোর্ট করুন'), exact: true })
    ).toBeVisible();
    await expect(
      registerFooterRow.getByRole('button', { name: tr('Download', 'ডাউনলোড'), exact: true })
    ).toBeVisible();
    await expect(
      registerFooterRow.getByRole('button', { name: tr('Print certificate', 'সনদ প্রিন্ট'), exact: true })
    ).toBeVisible();
    await expect(
      registerFooterRow.getByRole('button', { name: tr('Apply for correction', 'সংশোধনের আবেদন'), exact: true })
    ).toBeVisible();

    await detailModal.getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();
    await expect(detailModal).toHaveCount(0);

    // 8. Ordinary ReceiptView context (public payment status verification modal) shares the unified one-row horizontal footer
    await page.goto(`/?action=verify&lang=${language}`);
    const verifyModal = page.getByRole('dialog', {
      name: tr('Payment status & receipt', 'পেমেন্টের অবস্থা ও রসিদ'),
    });
    await expect(verifyModal).toBeVisible();
    await verifyModal
      .getByRole('button', { name: bn ? /রেফারেন্স ব্যবহার করুন:/ : /Use reference:/ })
      .first()
      .click();
    await expect(verifyModal.getByTestId('payment-certificate-document')).toBeVisible();
    const verifyFooterRow = verifyModal.locator('.taxpay-modal__footer .receipt-view__actions--unified');
    await assertUnifiedHorizontalFooter(verifyFooterRow, 3, isMobile);
    await verifyModal.getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();
  });
}


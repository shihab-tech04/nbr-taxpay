import { expect, test, type Locator } from '@playwright/test';
import { V11_PAYMENT_OPTIONS } from '../../src/data/v11PaymentOptions';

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

async function assertUnifiedHorizontalFooter(
  footerRow: Locator,
  expectedCount: number,
  isMobile: boolean,
  expectedPrimaryCount: 0 | 1 = 1
) {
  await expect(footerRow).toBeVisible();
  const buttons = footerRow.locator('button:visible');
  await expect(buttons).toHaveCount(expectedCount);

  const metrics = await footerRow.evaluate(async (row, mobile) => {
    // Visibility alone does not guarantee final geometry: the shared modal
    // enters at scale(.985). Wait for finite entrance/resize animations on
    // the actual modal and its ancestors before measuring touch targets.
    await document.fonts.ready;
    for(let pass=0;pass<3;pass++){
      const animations = new Set<Animation>();
      for(let el:Element|null=row;el;el=el.parentElement){
        for(const animation of el.getAnimations({subtree:el===row})){
          if(Number.isFinite(animation.effect?.getComputedTiming().endTime??Infinity)) animations.add(animation);
        }
      }
      await Promise.all([...animations].map(animation=>animation.finished.catch(()=>undefined)));
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    }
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
        ariaLabel: b.getAttribute('aria-label') || '',
        title: b.getAttribute('title') || '',
        text: (b.textContent || '').trim(),
      };
    });
    return {
      flexWrap: style.flexWrap,
      justifyContent: style.justifyContent,
      direction: style.direction,
      flexDirection: style.flexDirection,
      scrollWidth: row.scrollWidth,
      clientWidth: row.clientWidth,
      docOverflow: document.documentElement.scrollWidth - window.innerWidth,
      rowLeft: rowRect.left,
      rowRight: rowRect.right,
      viewportWidth: window.innerWidth,
      rects,
      mobile,
    };
  }, isMobile);

  expect(metrics.flexWrap).toBe('nowrap');
  expect(['flex-end', 'flow-end']).toContain(metrics.justifyContent);
  expect(['row', 'row-reverse']).toContain(metrics.flexDirection);

  const lastAction = metrics.rects[metrics.rects.length - 1];
  expect(lastAction).toBeDefined();
  const logicalEndIsLeft =
    (metrics.direction === 'rtl') !== metrics.flexDirection.endsWith('reverse');
  if (logicalEndIsLeft) {
    expect(lastAction!.left).toBeLessThanOrEqual(metrics.rowLeft + 2);
  } else {
    expect(lastAction!.right).toBeGreaterThanOrEqual(metrics.rowRight - 2);
  }
  expect(metrics.scrollWidth - metrics.clientWidth).toBeLessThanOrEqual(2);
  expect(metrics.docOverflow).toBeLessThanOrEqual(1);

  const primaries = metrics.rects.filter(r => r.isPrimary);
  expect(primaries.length).toBe(expectedPrimaryCount);
  if (expectedPrimaryCount === 1) {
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
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.ariaLabel.length).toBeGreaterThan(0);
      expect(r.width).toBeLessThanOrEqual(48);
    }
    if (i > 0) {
      const prev = metrics.rects[i - 1];
      expect(Math.abs(r.top - prev.top)).toBeLessThan(12);
      const gap = r.left - prev.right;
      expect(gap).toBeGreaterThanOrEqual(isMobile ? 3.5 : 5.5);
      expect(gap).toBeLessThanOrEqual(12);
    }
  }
}

for (const language of ['en', 'bn'] as const) {
  test(`Package 05 (F01–F06 & Unified Responsive Footer): feed failure/retry, right-aligned card actions, notification certificate PDF, multi-allocation picker & report retry idempotency, unavailable certificate, single register detail footer + independent read toggle & correction handoff (${language})`, async ({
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
    let failFirstReportPost = true;
    const reportRequestKeys: string[] = [];
    const notices = buildMultiCardFixture().map(item => ({
      ...item,
      isDismissed: false,
      dismissedAt: null as string | null,
    }));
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
      if (input.action === 'received-notice-state-list') {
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
      if (input.action === 'received-notice-state-dismiss') {
        const target = notices.find(n => n.eventId === input.eventId);
        if (!target) return route.fulfill({ status: 404, json: { success: false } });
        target.isDismissed = true;
        target.dismissedAt = createdAt;
        return send({
          eventId: target.eventId,
          isRead: target.isRead,
          acknowledgedAt: target.acknowledgedAt,
          isDismissed: target.isDismissed,
          dismissedAt: target.dismissedAt,
        });
      }
      if (input.action === 'received-notice-state-mark-read') {
        const target = notices.find(n => n.eventId === input.eventId);
        if (!target) return route.fulfill({ status: 404, json: { success: false } });
        target.isRead = true;
        target.acknowledgedAt = createdAt;
        return send({
          eventId: target.eventId,
          isRead: target.isRead,
          acknowledgedAt: target.acknowledgedAt,
          isDismissed: target.isDismissed,
          dismissedAt: target.dismissedAt,
        });
      }
      if (input.action === 'received-notice-state-mark-unread') {
        const target = notices.find(n => n.eventId === input.eventId);
        if (!target) return route.fulfill({ status: 404, json: { success: false } });
        target.isRead = false;
        target.acknowledgedAt = null;
        return send({
          eventId: target.eventId,
          isRead: target.isRead,
          acknowledgedAt: target.acknowledgedAt,
          isDismissed: target.isDismissed,
          dismissedAt: target.dismissedAt,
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
        return send({
          items: [
            {
              eventId: 'corr-notice-1',
              requestId: '00000000-0000-4000-8000-00000000c101',
              code: 'SUBMITTED',
              reference: 'REF-7001',
              detail: null,
              isRead: false,
              createdAt,
            },
          ],
          unreadCount: 3,
        });
      }
      if (url.pathname.endsWith('/corrections')) {
        if (route.request().method() === 'POST') {
          const body = route.request().postDataJSON() as Record<string, unknown>;
          reportRequestKeys.push(String(body.requestKey || ''));
          if (failFirstReportPost) {
            failFirstReportPost = false;
            return route.fulfill({ status: 503, json: { success: false, error: 'Temporary outage' } });
          }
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
    // Also verify correction-notice unread badge stays >= 14px and scoped to correctionNotices (3, never card count 5).
    const cardList = page.getByTestId('received-payment-card-list');
    await expect(cardList).toBeVisible();
    const cards = cardList.getByTestId('received-payment-card');
    await expect(cards).toHaveCount(5);
    const bellBadge = isMobile
      ? page.locator('[data-testid="unified-nav-notifications"] span, .citizen-header__notification span').last()
      : page.locator('.taxpayer-reference-links button').nth(5).locator('span').last();
    await expect(bellBadge).toHaveText('3');
    const bellBadgeFont = await bellBadge.evaluate(el => parseFloat(window.getComputedStyle(el).fontSize));
    expect(bellBadgeFont).toBeGreaterThanOrEqual(14);
    if (isMobile) {
      const bellOverflow = await page.locator('[data-testid="unified-nav-notifications"], .citizen-header__notification').first().evaluate(el => el.scrollWidth - el.clientWidth);
      expect(bellOverflow).toBeLessThanOrEqual(2);
    }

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
    // CSSOM can use either spelling for the same flex alignment. The rightAligned assertion checks the rendered edge.
    expect(['flex-end', 'flow-end']).toContain(cardActionMetrics.justifyContent);
    expect(cardActionMetrics.flexWrap).toBe('nowrap');
    expect(cardActionMetrics.sameRow).toBe(true);
    expect(cardActionMetrics.gap).toBeGreaterThanOrEqual(6);
    expect(cardActionMetrics.gap).toBeLessThanOrEqual(10);
    expect(cardActionMetrics.rightAligned).toBe(true);
    expect(cardActionMetrics.minFontSize).toBeGreaterThanOrEqual(14);

    // On desktop, verify >= 4 cards fit in viewport without scrolling at 1280x800 and 1440x900
    if (!isMobile) {
      const originalDesktop = page.viewportSize() ?? { width: 1280, height: 800 };
      for (const vp of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(vp);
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
      await page.setViewportSize(originalDesktop);
    } else {
      const originalMobile = page.viewportSize() ?? { width: 390, height: 844 };
      for (const vp of [{ width: 320, height: 720 }, { width: 375, height: 667 }, { width: 390, height: 844 }, { width: 430, height: 932 }]) {
        await page.setViewportSize(vp);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(1);
      }
      await page.setViewportSize(originalMobile);
    }

    // 3. F02: Open notification certificate on Card 1 -> unified horizontal footer (contract count = 3):
    // Report payment + Download secondary left of Apply for correction primary; no Print or Pay again; real PDF download.
    await firstCard.getByRole('button', { name: tr('View certificate', 'সনদ দেখুন'), exact: true }).click();
    const certDialog = page.getByRole('dialog').filter({ has: page.getByTestId('payment-certificate-document') });
    await expect(certDialog).toBeVisible();
    await expect(certDialog.getByRole('button', { name: tr('Print certificate', 'সনদ প্রিন্ট'), exact: true })).toHaveCount(0);
    await expect(certDialog.getByRole('button', { name: tr('Pay again', 'আবার পরিশোধ'), exact: true })).toHaveCount(0);

    const certFooterRow = certDialog.locator('.taxpay-modal__footer .receipt-view__actions--notification');
    await assertUnifiedHorizontalFooter(certFooterRow, 3, isMobile, 1);

    // Download yields a real PDF file starting with %PDF-
    const downloadPromise = page.waitForEvent('download');
    await certFooterRow.getByRole('button', { name: tr('Download', 'ডাউনলোড'), exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const pdfBytes = Buffer.concat(chunks);
    expect(pdfBytes.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfBytes.length).toBeGreaterThan(1000);
    const pdfText = pdfBytes.toString('latin1');
    const mediaBoxes = pdfText.match(/\/MediaBox\s*\[[^\]]+\]/g) ?? [];
    expect(mediaBoxes.some(box => /\[\s*0\s+0\s+595\.2[78]\d*\s+841\.8[89]\d*\s*\]/.test(box))).toBe(true);

    // Return to card list via Back button and verify focus returns to Card 1 View certificate
    await certDialog.getByRole('button', { name: tr('Back', 'ফিরে যান'), exact: true }).click();
    await expect(firstCard.getByRole('button', { name: tr('View certificate', 'সনদ দেখুন'), exact: true })).toBeFocused();

    // 4. F04: Multi-allocation picker (Card 1 has 2 rows) -> Cancel secondary left of Continue primary (contract count = 2)
    await firstCard.getByRole('button', { name: tr('Report payment', 'পেমেন্ট রিপোর্ট করুন'), exact: true }).click();
    const picker = page.getByTestId('received-payment-case-target');
    await expect(picker).toBeVisible();
    const pickerDialog = page.getByRole('dialog').filter({ has: picker });
    const pickerFooterRow = pickerDialog.locator('.taxpay-modal__footer .receipt-view__actions--unified');
    await assertUnifiedHorizontalFooter(pickerFooterRow, 2, isMobile, 1);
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
    await assertUnifiedHorizontalFooter(unavailableFooterRow, 2, isMobile, 1);
    await unavailableDialog.getByRole('button', { name: tr('Back', 'ফিরে যান'), exact: true }).click();

    // 6. F04 + F06: Multi-allocation picker Continue -> Report payment modal -> 503 failure & single-key retry idempotency -> ACKNOWLEDGED submission
    await firstCard.getByRole('button', { name: tr('Report payment', 'পেমেন্ট রিপোর্ট করুন'), exact: true }).click();
    await expect(picker).toBeVisible();
    await picker.locator('input[type="radio"]').nth(1).check();
    await pickerFooterRow.getByRole('button', { name: tr('Continue', 'চালিয়ে যান'), exact: true }).click();

    const reportDialog = page.getByRole('dialog', { name: tr('Report payment', 'পেমেন্ট রিপোর্ট করুন'), exact: true });
    await expect(reportDialog).toBeVisible();
    await expect(reportDialog).toContainText('2025-26');
    const reportFooterRow = reportDialog.locator('.taxpay-modal__footer .receipt-view__actions--unified');
    await assertUnifiedHorizontalFooter(reportFooterRow, 2, isMobile, 1);

    await reportDialog.getByRole('combobox').selectOption({ index: 1 });
    await reportDialog.locator('textarea').fill('Unauthorized allocation under verification');
    const submitReportBtn = reportFooterRow.getByRole('button', { name: tr('Submit report', 'রিপোর্ট জমা দিন'), exact: true });
    await submitReportBtn.click();
    await expect(reportDialog.getByRole('alert')).toContainText(
      tr('Report could not be confirmed.', 'রিপোর্ট নিশ্চিত করা যায়নি।')
    );
    expect(reportRequestKeys.length).toBe(1);
    expect(savedReports.length).toBe(0);

    // Retry reuses the exact same idempotency requestKey without duplicating the report
    await submitReportBtn.click();
    await expect(reportDialog).toContainText('00000000-0000-4000-8000-000000009911');
    expect(reportRequestKeys.length).toBe(2);
    expect(reportRequestKeys[1]).toBe(reportRequestKeys[0]);
    expect(savedReports.length).toBe(1);

    // After ACKNOWLEDGED report submission, only Close remains in the unified footer (contract count = 1, 0 primary)
    await assertUnifiedHorizontalFooter(reportFooterRow, 1, isMobile, 0);
    await reportFooterRow.getByRole('button', { name: tr('Close', 'বন্ধ করুন'), exact: true }).click();
    await expect(reportDialog).toHaveCount(0);

    // 6b. AuthorizationRequestPopup Apply for correction -> multi-allocation picker -> Continue routes connected preview accounts via secure_workspace?returnTo=corrections with exact targetAllocationId queued
    await firstCard.getByRole('button', { name: tr('View certificate', 'সনদ দেখুন'), exact: true }).click();
    await expect(certDialog).toBeVisible();
    await certFooterRow.getByRole('button', { name: tr('Apply for correction', 'সংশোধনের আবেদন'), exact: true }).click();
    await expect(picker).toBeVisible();
    await picker.locator('input[type="radio"]').nth(1).check();
    await pickerFooterRow.getByRole('button', { name: tr('Continue', 'চালিয়ে যান'), exact: true }).click();
    await expect(page).toHaveURL(/action=secure_workspace/);
    await expect(page).toHaveURL(/returnTo=corrections/);
    const queuedIntent = await page.evaluate(() => {
      const raw = sessionStorage.getItem('sohojkor.received-payment-case-intent.v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(queuedIntent).toMatchObject({
      eventId: '00000000-0000-4000-8000-000000007001:allocation:2',
      originalReference: 'REF-7001',
      targetAllocationId: 'alloc-7001-2',
      caseKind: 'CORRECTION_REVIEW',
    });

    // Re-establish preview session after testing the real Auth boundary before Step 7 register checks
    await page.evaluate(s => {
      sessionStorage.setItem('taxpay-taxpayer-preview-user', s.profileId);
      sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify(s));
    }, settings);

    // 7. F03: ReceivedPaymentNoticeRegister Payment details modal -> single footer owner, independent contract count (5 with readToggle, 4 in legacy ACK mode), print check, read toggle + reload persistence, and Apply for correction handoff
    await page.goto(`/?action=history&activityView=received&lang=${language}`);
    const reopenedCardsModal = page.getByRole('dialog').filter({ has: page.getByTestId('received-payment-card-list') });
    await expect(reopenedCardsModal).toBeVisible();
    await reopenedCardsModal.getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();
    await expect(reopenedCardsModal).toHaveCount(0);

    const register = page.getByTestId('recipient-activity-payments');
    await expect(register).toBeVisible();
    // The approved compact register keeps the payment reference in Details,
    // but reference search must still resolve the exact owned allocations.
    const referenceSearch = register.getByRole('searchbox', { name: tr('Find a received payment', 'প্রাপ্ত পেমেন্ট খুঁজুন') });
    const visibleRows = register.locator('tbody tr[data-clickable-row="true"]:visible, li.taxpay-mobile-table-card[role="button"]:visible');
    const giftRow = visibleRows.filter({ has: page.getByText('2026-27', { exact: true }) });
    const findGiftAllocation = async () => {
      await referenceSearch.fill('REF-7001');
      await expect(visibleRows).toHaveCount(2);
      await expect(giftRow).toHaveCount(1);
      await expect(giftRow).toBeVisible();
    };
    await findGiftAllocation();
    await giftRow.click();

    const detailModal = page.getByRole('dialog', { name: tr('Payment details', 'পেমেন্টের বিস্তারিত') });
    await expect(detailModal).toBeVisible();
    await expect(detailModal.getByTestId('payment-certificate-document')).toBeVisible();
    await expect(detailModal.getByText('REF-7001', { exact: true }).first()).toBeVisible();

    await expect(detailModal.locator('.taxpay-modal__footer .receipt-view__actions')).toHaveCount(1);
    await expect(detailModal.locator('.taxpay-modal__footer').getByRole('button', { name: tr('Close', 'বন্ধ করুন'), exact: true })).toHaveCount(0);

    const registerFooterRow = detailModal.locator('.taxpay-modal__footer .receipt-view__actions--register');
    const expectedEligibleRegisterButtons = independentReadState ? 5 : 4;
    if (independentReadState) {
      await expect(
        registerFooterRow.getByRole('button', { name: tr('Mark as unread', 'অপঠিত করুন'), exact: true })
      ).toBeEnabled();
    }
    await assertUnifiedHorizontalFooter(registerFooterRow, expectedEligibleRegisterButtons, isMobile, 1);

    if (isMobile) {
      const originalViewport = page.viewportSize() ?? { width: 390, height: 844 };
      await page.setViewportSize({ width: 320, height: 720 });
      await assertUnifiedHorizontalFooter(registerFooterRow, expectedEligibleRegisterButtons, true, 1);
      await page.setViewportSize(originalViewport);
    } else {
      const originalViewport = page.viewportSize() ?? { width: 1280, height: 800 };
      await page.setViewportSize({ width: 768, height: 1024 });
      await assertUnifiedHorizontalFooter(registerFooterRow, expectedEligibleRegisterButtons, true, 1);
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

    // Verify Print certificate builds print iframe with A4 portrait rule + certificate image pages and invokes print()
    await page.evaluate(() => {
      const w = window as unknown as { __printCalls?: number; __printImages?: number; __printSrcdoc?: string };
      w.__printCalls = 0;
      w.__printImages = 0;
      w.__printSrcdoc = '';
      const obs = new MutationObserver(mutations => {
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node instanceof HTMLIFrameElement && node.title === 'Payment certificate print') {
              w.__printSrcdoc = node.srcdoc || '';
              node.addEventListener('load', () => {
                const win = node.contentWindow;
                if (win) {
                  w.__printImages = node.contentDocument?.images.length ?? 0;
                  win.print = () => {
                    w.__printCalls = (w.__printCalls ?? 0) + 1;
                    win.dispatchEvent(new Event('afterprint'));
                  };
                }
              });
            }
          }
        }
      });
      obs.observe(document.body, { childList: true });
    });
    await registerFooterRow.getByRole('button', { name: tr('Print certificate', 'সনদ প্রিন্ট'), exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => (window as unknown as { __printCalls?: number }).__printCalls ?? 0))
      .toBe(1);
    const printResult = await page.evaluate(() => {
      const w = window as unknown as { __printImages?: number; __printSrcdoc?: string };
      return { images: w.__printImages ?? 0, srcdoc: w.__printSrcdoc ?? '' };
    });
    expect(printResult.images).toBeGreaterThanOrEqual(1);
    expect(printResult.srcdoc).toContain('@page{size:A4 portrait;margin:12mm}');

    // Independent read/unread toggle persists across page reload without re-opening dismissed popup
    if (independentReadState) {
      await registerFooterRow.getByRole('button', { name: tr('Mark as unread', 'অপঠিত করুন'), exact: true }).click();
      await expect(
        registerFooterRow.getByRole('button', { name: tr('Mark as read', 'পঠিত করুন'), exact: true })
      ).toBeEnabled();
      await detailModal.getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();
      await expect(detailModal).toHaveCount(0);

      await page.reload();
      await expect(register).toBeVisible();
      // Dismissed popup must not reappear after reload even though one allocation was marked unread
      await expect(page.getByRole('dialog').filter({ has: page.getByTestId('received-payment-card-list') })).toHaveCount(0);
      await findGiftAllocation();
      await giftRow.click();
      await expect(detailModal).toBeVisible();
      await expect(detailModal.getByText('REF-7001', { exact: true }).first()).toBeVisible();
      await expect(
        registerFooterRow.getByRole('button', { name: tr('Mark as unread', 'অপঠিত করুন'), exact: true })
      ).toBeEnabled();
    }

    // Apply for correction on connected preview routes to secure_workspace?returnTo=corrections (never skips auth)
    await registerFooterRow.getByRole('button', { name: tr('Apply for correction', 'সংশোধনের আবেদন'), exact: true }).click();
    await expect(detailModal).toHaveCount(0);
    await expect(page).toHaveURL(/action=secure_workspace/);
    await expect(page).toHaveURL(/returnTo=corrections/);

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
    await assertUnifiedHorizontalFooter(verifyFooterRow, 3, isMobile, 0);
    await verifyModal.getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();
  });

  test(`Package 05 Multi-page (>1 page) A4 PDF & Print pagination (${language})`, async ({ page }) => {
    test.skip(process.env.VITE_RECIPIENT_NOTICE_FEED_ENABLED !== 'true', 'Requires recipient notice feed flag.');
    test.slow();
    const bn = language === 'bn';
    const tr = (en: string, bangla: string) => (bn ? bangla : en);
    const payMulti = '00000000-0000-4000-8000-000000007015';
    const payMultiDetail = '00000000-0000-4000-8000-000000007016';
    const multiAllocations = Array.from({ length: 16 }, (_, idx) => ({
      eventId: `${payMulti}:allocation:${idx + 11}`,
      paymentId: payMulti,
      allocationId: `alloc-7015-${idx + 11}`,
      recipientTin: null,
      serviceCode: 'GIFT_TAX',
      headId: 'GIFT',
      assessmentYear: idx % 2 === 0 ? '2026-27' : '2025-26',
      amountMinor: 10000 + idx * 500,
      receiptReference: 'REF-7015',
      createdAt: '2026-11-26T10:30:00Z',
      payerName: 'Farhana Rahman',
      paymentStatus: 'SIMULATED_SUCCESS',
      isRead: false,
      acknowledgedAt: null,
      isDismissed: false,
      dismissedAt: null,
    }));
    const settings = { profileId: 'user2', capability, paymentSessionId, language, selectedListId: null };
    await page.addInitScript(s => {
      if (!sessionStorage.getItem('pkg05-multipage-init')) {
        sessionStorage.setItem('pkg05-multipage-init', '1');
        sessionStorage.setItem('taxpay-taxpayer-preview-user', s.profileId);
        sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify(s));
      }
    }, settings);
    await page.route('**/auth/v1/user', route => route.fulfill({ status: 401, json: {} }));
    await page.route('**/functions/v1/taxpay-guest-beneficiaries', async route => {
      const input = route.request().postDataJSON() as Record<string, unknown>;
      const send = (data: unknown) => route.fulfill({ json: { success: true, data } });
      if (input.action === 'demo-settings' || input.action === 'demo-login') return send(settings);
      if (['received-notices-list', 'received-notices-unread', 'received-notice-state-list'].includes(String(input.action))) {
        return send({ items: multiAllocations, total: multiAllocations.length, offset: 0, limit: 100, hasMore: false });
      }
      if (input.action === 'received-notices-ack') {
        const target = multiAllocations.find(n => n.eventId === input.eventId);
        if (!target) return route.fulfill({ status: 404, json: { success: false } });
        target.isRead = true;
        target.acknowledgedAt = '2026-11-26T10:35:00Z';
        return send({ eventId: target.eventId, isRead: target.isRead, acknowledgedAt: target.acknowledgedAt });
      }
      if (input.action === 'received-notice-state-dismiss') {
        const target = multiAllocations.find(n => n.eventId === input.eventId);
        if (!target) return route.fulfill({ status: 404, json: { success: false } });
        target.isDismissed = true;
        target.dismissedAt = '2026-11-26T10:35:00Z';
        return send({
          eventId: target.eventId,
          isRead: target.isRead,
          acknowledgedAt: target.acknowledgedAt,
          isDismissed: target.isDismissed,
          dismissedAt: target.dismissedAt,
        });
      }
      if (['lists', 'people', 'payment-draft-list'].includes(String(input.action))) return send([]);
      if (input.action === 'open') return send({ active: true });
      return send(null);
    });
    await page.route('**/functions/v1/demo-story1-taxpay/**', async route => {
      const url = new URL(route.request().url());
      const send = (data: unknown) => route.fulfill({ json: { success: true, simulationOnly: true, data } });
      if (url.pathname.endsWith('/corrections/notices')) return send({ items: [], unreadCount: 0 });
      if (url.pathname.endsWith(`/payments/${payMultiDetail}`)) {
        const allocItems = multiAllocations.map((a, idx) => ({
          allocationId: `alloc-7016-${idx + 11}`,
          taxpayerName: 'Sample Taxpayer',
          taxpayerTin: '111111111111',
          paymentServiceEn: 'Advance Tax',
          paymentServiceBn: 'অগ্রিম কর',
          assessmentYear: a.assessmentYear,
          amountMinor: a.amountMinor,
          economicCode: '1141',
          headId: 101,
          headNameEn: 'Advance Tax',
          headNameBn: 'অগ্রিম কর',
        }));
        const totalMinor = multiAllocations.reduce((s, a) => s + a.amountMinor, 0);
        return send({
          id: payMultiDetail,
          status: 'SIMULATED_SUCCESS',
          createdAt: '2026-11-26T10:30:00Z',
          data: {
            origin: 'TAXPAY_UI',
            service: 'ADVANCE_TAX',
            amountMinor: totalMinor,
            details: {
              localServiceCode: 'ADVANCE_TAX',
              receiptReference: 'REF-7016',
              paymentMethod: 'SIMULATED',
              payerName: 'Farhana Rahman',
              payerTin: '222222222222',
              payerMode: 'OTHER',
              taxpayerName: 'Sample Taxpayer',
              taxpayerTin: '111111111111',
              assessmentYear: '2026-27',
              allocationContractVersion: 3,
              allocations: allocItems.map(a => ({
                allocationId: a.allocationId,
                taxpayerTin: a.taxpayerTin,
                taxpayerName: a.taxpayerName,
                assessmentYear: a.assessmentYear,
                amountMinor: a.amountMinor,
                headId: a.headId,
                economicCode: a.economicCode,
              })),
              lines: allocItems.map(a => ({
                beneficiary: 'SAVED_TIN:' + a.taxpayerTin,
                category: 'ADVANCE_TAX',
                assessmentYear: a.assessmentYear,
                amountMinor: a.amountMinor,
                taxpayerTin: a.taxpayerTin,
                taxpayerName: a.taxpayerName,
                headId: a.headId,
                economicCode: a.economicCode,
                headNameEn: a.headNameEn,
                headNameBn: a.headNameBn,
                totalAmount: a.amountMinor / 100,
              })),
              receiptLines: allocItems.map(a => ({
                headId: a.headId,
                headNameEn: a.headNameEn,
                headNameBn: a.headNameBn,
                economicCode: a.economicCode,
                taxAmount: a.amountMinor / 100,
                penaltyAmount: 0,
                surchargeAmount: 0,
                interestAmount: 0,
                totalAmount: a.amountMinor / 100,
              })),
              receiptSnapshot: {
                challanNo: 'REF-7016',
                tokenNumber: 'SIM-' + payMultiDetail.slice(0, 12),
                paymentCategory: 'ADVANCE_TAX',
                assessmentYear: '2026-27',
                payerName: 'Farhana Rahman',
                payerTin: '222222222222',
                taxpayerName: 'Sample Taxpayer',
                taxpayerTin: '111111111111',
                taxZone: 'Dhaka-1',
                taxCircle: 'Circle-1',
                items: allocItems.map(a => ({
                  headId: a.headId,
                  headNameEn: a.headNameEn,
                  headNameBn: a.headNameBn,
                  economicCode: a.economicCode,
                  taxAmount: a.amountMinor / 100,
                  penaltyAmount: 0,
                  surchargeAmount: 0,
                  interestAmount: 0,
                  totalAmount: a.amountMinor / 100,
                })),
                allocationItems: allocItems.map(a => ({
                  allocationId: a.allocationId,
                  taxpayerName: a.taxpayerName,
                  taxpayerTin: a.taxpayerTin,
                  paymentServiceEn: a.paymentServiceEn,
                  paymentServiceBn: a.paymentServiceBn,
                  assessmentYear: a.assessmentYear,
                  amountMinor: a.amountMinor,
                  economicCode: a.economicCode,
                })),
                totalAmount: totalMinor / 100,
                paymentMethod: 'SIMULATED',
                gatewayTransactionId: 'SIM-TXN-' + payMultiDetail,
                treasuryStatus: 'GATEWAY_SUCCESS',
                taxCreditStatus: 'PENDING_RECONCILIATION',
                isSimulatedDemo: true,
                isRepresentativePayment: true,
                isWithholding: false,
                createdAt: '2026-11-26T10:30:00Z',
                completedAt: '2026-11-26T10:30:00Z',
              },
            },
          },
        });
      }
      return send([]);
    });

    await page.goto(`/?action=history&activityView=received&lang=${language}`);
    const cardList = page.getByTestId('received-payment-card-list');
    await expect(cardList).toBeVisible();
    const firstCard = cardList.getByTestId('received-payment-card').first();
    await firstCard.getByRole('button', { name: tr('View certificate', 'সনদ দেখুন'), exact: true }).click();
    const certDialog = page.getByRole('dialog').filter({ has: page.getByTestId('payment-certificate-document') });
    await expect(certDialog).toBeVisible();
    await expect(certDialog.getByTestId('payment-certificate-line-row')).toHaveCount(multiAllocations.length);
    await expect(certDialog.getByRole('button', { name: tr('Print certificate', 'সনদ প্রিন্ট'), exact: true })).toHaveCount(0);

    const downloadPromise = page.waitForEvent('download');
    await certDialog.locator('.taxpay-modal__footer').getByRole('button', { name: tr('Download', 'ডাউনলোড'), exact: true }).click();
    const download = await downloadPromise;
    const chunks: Buffer[] = [];
    for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
    const pdfText = Buffer.concat(chunks).toString('latin1');
    expect(pdfText.slice(0, 5)).toBe('%PDF-');
    const mediaBoxes = pdfText.match(/\/MediaBox\s*\[[^\]]+\]/g) ?? [];
    expect(mediaBoxes.length).toBeGreaterThanOrEqual(2);
    expect(mediaBoxes.every(box => /\[\s*0\s+0\s+595\.2[78]\d*\s+841\.8[89]\d*\s*\]/.test(box))).toBe(true);
    const pageCounts = Array.from(pdfText.matchAll(/\/Count\s+(\d+)/g), m => Number(m[1]));
    expect(Math.max(0, ...pageCounts)).toBeGreaterThanOrEqual(2);

    await certDialog.getByRole('button', { name: tr('Back', 'ফিরে যান'), exact: true }).click();
    await page.getByRole('dialog').filter({ has: cardList }).getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();
    await expect(cardList).toBeHidden();

    const row = page.getByTestId('recipient-activity-payments')
      .locator('tbody tr[data-clickable-row="true"]:visible, li.taxpay-mobile-table-card[role="button"]:visible')
      .first();
    await row.click();
    const detailModal = page.getByRole('dialog', { name: tr('Payment details', 'পেমেন্টের বিস্তারিত') });
    await expect(detailModal).toBeVisible();
    // The Activity row is one authorized allocation, not the 16-line notification parent.
    await expect(detailModal.getByTestId('payment-certificate-line-row')).toHaveCount(1);
    const singleDownloadPromise = page.waitForEvent('download');
    await detailModal.getByRole('button', { name: tr('Download', 'ডাউনলোড'), exact: true }).click();
    const singleDownload = await singleDownloadPromise;
    const singleChunks: Buffer[] = [];
    for await (const chunk of await singleDownload.createReadStream()) singleChunks.push(Buffer.from(chunk));
    const singlePdf = Buffer.concat(singleChunks).toString('latin1');
    expect(singlePdf.slice(0, 5)).toBe('%PDF-');
    const singleBoxes = singlePdf.match(/\/MediaBox\s*\[[^\]]+\]/g) ?? [];
    expect(singleBoxes.length).toBe(1);
    expect(singleBoxes.every(box => /\[\s*0\s+0\s+595\.2[78]\d*\s+841\.8[89]\d*\s*\]/.test(box))).toBe(true);

    const installPrintProbe = async (target: import('@playwright/test').Page) => target.evaluate(() => {
      const w = window as unknown as { __multiPrintCalls?: number; __multiPrintImages?: number; __multiPrintSrcdoc?: string };
      w.__multiPrintCalls = 0;
      w.__multiPrintImages = 0;
      w.__multiPrintSrcdoc = '';
      const obs = new MutationObserver(mutations => {
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node instanceof HTMLIFrameElement && node.title === 'Payment certificate print') {
              w.__multiPrintSrcdoc = node.srcdoc || '';
              node.addEventListener('load', () => {
                const win = node.contentWindow;
                if (win) {
                  w.__multiPrintImages = node.contentDocument?.images.length ?? 0;
                  win.print = () => {
                    w.__multiPrintCalls = (w.__multiPrintCalls ?? 0) + 1;
                    win.dispatchEvent(new Event('afterprint'));
                  };
                }
              });
            }
          }
        }
      });
      obs.observe(document.body, { childList: true });
    });
    await installPrintProbe(page);
    await detailModal.locator('.taxpay-modal__footer').getByRole('button', { name: tr('Print certificate', 'সনদ প্রিন্ট'), exact: true }).click();
    await expect.poll(async () => page.evaluate(() => (window as unknown as { __multiPrintCalls?: number }).__multiPrintCalls ?? 0)).toBe(1);
    const singlePrint = await page.evaluate(() => {
      const w = window as unknown as { __multiPrintImages?: number; __multiPrintSrcdoc?: string };
      return { images: w.__multiPrintImages ?? 0, srcdoc: w.__multiPrintSrcdoc ?? '' };
    });
    expect(singlePrint.images).toBe(singleBoxes.length);
    expect(singlePrint.srcdoc).toContain('@page{size:A4 portrait;margin:12mm}');

    // Preserve the multipage Print requirement on an actual print-enabled
    // certificate context (both public verify receipt-lookup and payment_details).
    const printPage = await page.context().newPage();
    try {
      const publicReference = 'ACS-2026-77889911';
      const publicId = '00000000-0000-4000-8000-000000007016';
      const items = V11_PAYMENT_OPTIONS.filter(head => head.status === 'ACTIVE' && !head.isWithholding && head.category !== 'TAX_WITH_RETURN').slice(0, 16).map((head, index) => ({
        headId: head.id, economicCode: head.economicCode, headNameEn: head.nameEn, taxAmount: index + 1,
        penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: index + 1,
      }));
      expect(items).toHaveLength(16);
      const totalAmount = items.reduce((sum, item) => sum + item.totalAmount, 0);
      const snapshot = {
        id: 'rcpt-pagination', challanNo: publicReference, tokenNumber: 'TKN-778899', gatewayTransactionId: 'BKSH-TXN-778899',
        paymentCategory: 'OTHER_TAX_PAYMENT', assessmentYear: '2026-27', payerName: 'Sample Taxpayer', payerTin: 'GUEST',
        taxpayerTin: '123456789012', receiptMobile: '01712345678', isRepresentativePayment: false,
        taxZone: '—', taxCircle: '—', isWithholding: false, items, totalAmount, paymentMethod: 'BKASH',
        treasuryStatus: 'GATEWAY_SUCCESS', taxCreditStatus: 'PENDING_RECONCILIATION',
        createdAt: '2026-11-26T10:30:00Z', completedAt: '2026-11-26T10:30:00Z', isSimulatedDemo: true,
      };
      await printPage.route('**/*.supabase.co/**', route => route.abort());
      await printPage.route(/\/demo-story1-taxpay\/payments\?sessionId=/, route => route.fulfill({
        status: 200, json: { success: true, data: { items: [{ id: publicId, service: 'OTHER_TAX_PAYMENT', amountMinor: totalAmount * 100, status: 'SIMULATED_SUCCESS' }], total: 1 } },
      }));
      await printPage.route(/\/demo-story1-taxpay\/payments\/[0-9a-f-]+\?sessionId=/, route => route.fulfill({
        status: 200, json: { success: true, simulationOnly: true, data: { id: publicId, status: 'SIMULATED_SUCCESS', data: { details: { receiptSnapshot: snapshot } } } },
      }));
      await printPage.goto('/?action=verify&lang=' + language);
      await printPage.locator('#receipt-lookup-reference').fill(publicReference);
      await printPage.locator('#receipt-lookup-mobile').fill('01712345678');
      await printPage.locator('.receipt-lookup__submit').click();
      const receipt = printPage.locator('.receipt-view');
      await expect(receipt.getByTestId('payment-certificate-reference')).toContainText('SK-PC-' + publicId);
      await expect(receipt.getByTestId('payment-certificate-line-row')).toHaveCount(items.length);
      const printDialog = printPage.getByRole('dialog').filter({ has: printPage.getByTestId('payment-certificate-document') });
      const printFooter = printDialog.locator('.taxpay-modal__footer');
      await expect(printFooter.getByRole('button', { name: tr('Download', 'ডাউনলোড'), exact: true })).toBeVisible();
      const pdfPromise = printPage.waitForEvent('download');
      await printFooter.getByRole('button', { name: tr('Download', 'ডাউনলোড'), exact: true }).click();
      const pdf = await pdfPromise;
      const publicChunks: Buffer[] = [];
      for await (const chunk of await pdf.createReadStream()) publicChunks.push(Buffer.from(chunk));
      const publicPdf = Buffer.concat(publicChunks).toString('latin1');
      expect(publicPdf.slice(0, 5)).toBe('%PDF-');
      const publicBoxes = publicPdf.match(/\/MediaBox\s*\[[^\]]+\]/g) ?? [];
      expect(publicBoxes.length).toBeGreaterThanOrEqual(2);
      expect(publicBoxes.every(box => /\[\s*0\s+0\s+595\.2[78]\d*\s+841\.8[89]\d*\s*\]/.test(box))).toBe(true);
      const publicCounts = Array.from(publicPdf.matchAll(/\/Count\s+(\d+)/g), m => Number(m[1]));
      expect(Math.max(0, ...publicCounts)).toBe(publicBoxes.length);
      await installPrintProbe(printPage);
      await printFooter.getByRole('button', { name: tr('Print certificate', 'সনদ প্রিন্ট'), exact: true }).click();
      await expect.poll(() => printPage.evaluate(() => (window as unknown as { __multiPrintCalls?: number }).__multiPrintCalls ?? 0)).toBe(1);
      const publicPrint = await printPage.evaluate(() => {
        const w = window as unknown as { __multiPrintImages?: number; __multiPrintSrcdoc?: string };
        return { images: w.__multiPrintImages ?? 0, srcdoc: w.__multiPrintSrcdoc ?? '' };
      });
      expect(publicPrint.images).toBeGreaterThanOrEqual(2);
      expect(publicPrint.images).toBe(publicBoxes.length);
      expect(publicPrint.srcdoc).toContain('@page{size:A4 portrait;margin:12mm}');
    } finally { await printPage.close(); }

    await page.evaluate(() => {
      sessionStorage.removeItem('taxpay-taxpayer-preview-user');
      sessionStorage.removeItem('korbritto.demo-profile-session.v1');
    });
    await page.goto(`/?action=payment_details&transactionId=${payMultiDetail}&lang=${language}`);
    const multiDetailDialog = page.getByRole('dialog').filter({ has: page.getByTestId('payment-certificate-document') });
    await expect(multiDetailDialog).toBeVisible();
    await expect(multiDetailDialog.getByTestId('payment-certificate-line-row')).toHaveCount(multiAllocations.length);
    const multiDetailDownloadPromise = page.waitForEvent('download');
    await multiDetailDialog.locator('.taxpay-modal__footer').getByRole('button', { name: tr('Download', 'ডাউনলোড'), exact: true }).click();
    const multiDetailDownload = await multiDetailDownloadPromise;
    const multiDetailChunks: Buffer[] = [];
    for await (const chunk of await multiDetailDownload.createReadStream()) multiDetailChunks.push(Buffer.from(chunk));
    const multiDetailPdf = Buffer.concat(multiDetailChunks).toString('latin1');
    expect(multiDetailPdf.slice(0, 5)).toBe('%PDF-');
    const multiDetailBoxes = multiDetailPdf.match(/\/MediaBox\s*\[[^\]]+\]/g) ?? [];
    expect(multiDetailBoxes.length).toBeGreaterThanOrEqual(2);
    expect(multiDetailBoxes.every(box => /\[\s*0\s+0\s+595\.2[78]\d*\s+841\.8[89]\d*\s*\]/.test(box))).toBe(true);
    const multiDetailCounts = Array.from(multiDetailPdf.matchAll(/\/Count\s+(\d+)/g), m => Number(m[1]));
    expect(Math.max(0, ...multiDetailCounts)).toBe(multiDetailBoxes.length);

    await installPrintProbe(page);
    await multiDetailDialog.locator('.taxpay-modal__footer').getByRole('button', { name: tr('Print certificate', 'সনদ প্রিন্ট'), exact: true }).click();
    await expect.poll(async () => page.evaluate(() => (window as unknown as { __multiPrintCalls?: number }).__multiPrintCalls ?? 0)).toBe(1);
    const multiPrint = await page.evaluate(() => {
      const w = window as unknown as { __multiPrintImages?: number; __multiPrintSrcdoc?: string };
      return { images: w.__multiPrintImages ?? 0, srcdoc: w.__multiPrintSrcdoc ?? '' };
    });
    expect(multiPrint.images).toBeGreaterThanOrEqual(2);
    expect(multiPrint.images).toBe(multiDetailBoxes.length);
    expect(multiPrint.srcdoc).toContain('@page{size:A4 portrait;margin:12mm}');
  });

  test(`Signed-in CorrectionInquiries full lifecycle: allocation handoff, error mapping, attribution change, persistence & direct Super Admin APPROVE/REJECT timeline (${language})`, async ({ page }) => {
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    test.skip(process.env.VITE_SUPABASE_DISABLED === 'true' || !supabaseUrl, 'Requires Supabase URL config');
    const storageKey = `sb-${new URL(supabaseUrl!).hostname.split('.')[0]}-auth-token`;
    const bn = language === 'bn';
    const tr = (en: string, bangla: string) => (bn ? bangla : en);
    const owner = {
      id: '00000000-0000-4000-8000-00000000a001',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'correction-owner@example.invalid',
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    };
    const otherOwner = {
      id: '00000000-0000-4000-8000-00000000a099',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'other-owner@example.invalid',
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    };
    let activeUser = owner;
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const makeToken = (uid: string) => {
      const claims = Buffer.from(JSON.stringify({ sub: uid, aud: 'authenticated', exp: expiresAt })).toString('base64url');
      return `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${claims}.fixture`;
    };
    const accessToken = makeToken(owner.id);
    const otherAccessToken = makeToken(otherOwner.id);
    const savedRows: Array<Record<string, unknown>> = [];
    const savedEvents: Array<Record<string, unknown>> = [];
    let submitAttempt = 0;
    const rejectInquiryId = '00000000-0000-4000-8000-00000000c902';
    const legacyInquiryId = '00000000-0000-4000-8000-00000000c903';

    await page.addInitScript(({ storageKey, owner, accessToken, expiresAt }) => {
      if (!localStorage.getItem(storageKey)) {
        localStorage.setItem(storageKey, JSON.stringify({
          access_token: accessToken,
          refresh_token: 'fixture-refresh',
          expires_at: expiresAt,
          user: owner,
        }));
      }
      if (!sessionStorage.getItem('pkg05-auth-corr-init')) {
        sessionStorage.setItem('pkg05-auth-corr-init', '1');
        sessionStorage.setItem('sohojkor.received-payment-case-intent.v1', JSON.stringify({
          eventId: '00000000-0000-4000-8000-000000007001:allocation:2',
          originalReference: 'REF-7001',
          targetAllocationId: 'alloc-7001-2',
          caseKind: 'CORRECTION_REVIEW',
          createdAt: Date.now(),
        }));
      }
    }, { storageKey, owner, accessToken, expiresAt });

    await page.route(`${supabaseUrl}/**`, async route => {
      const req = route.request();
      const url = new URL(req.url());
      const corsHeaders = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization, apikey, content-type, prefer, x-client-info',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders });
      const authHeader = req.headers()['authorization'] ?? '';
      const requestOwnerId = authHeader.includes(otherAccessToken) ? otherOwner.id : owner.id;
      if (url.pathname === '/auth/v1/user') {
        return route.fulfill({ json: requestOwnerId === otherOwner.id ? otherOwner : activeUser, headers: corsHeaders });
      }
      if (url.pathname === '/rest/v1/rpc/taxpay_claim_office_initiated_corrections') return route.fulfill({ json: 0, headers: corsHeaders });
      if (url.pathname === '/rest/v1/rpc/taxpay_account_received_payment_notices') return route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 100, hasMore: false }, headers: corsHeaders });
      if (url.pathname === '/rest/v1/taxpay_correction_inquiries') {
        if (requestOwnerId !== owner.id) return route.fulfill({ json: [], headers: corsHeaders });
        if (req.method() === 'POST') {
          submitAttempt += 1;
          if (submitAttempt === 1) {
            return route.fulfill({ status: 400, json: { message: 'CORRECTION_ORIGINAL_PAYMENT_NOT_LINKED' }, headers: corsHeaders });
          }
          if (submitAttempt === 2) {
            return route.fulfill({ status: 503, json: { message: 'Service temporarily unavailable' }, headers: corsHeaders });
          }
          const payload = req.postDataJSON() as Record<string, unknown>;
          expect(payload.requester_uid).toBe(owner.id);
          expect(payload.target_allocation_id).toBe('alloc-7001-2');
          expect(payload.change_kind).toBe('ASSESSMENT_YEAR');
          expect(payload.old_value).toBe('2025-26');
          expect(payload.new_value).toBe('2024-25');
          const createdRow = {
            inquiry_id: '00000000-0000-4000-8000-00000000c901',
            original_reference: payload.original_reference,
            case_kind: payload.case_kind ?? 'CORRECTION_REVIEW',
            evidence_state: 'PENDING_EVIDENCE',
            created_at: '2026-11-26T11:00:00Z',
            reason: payload.reason,
            requested_outcome: payload.requested_outcome,
            evidence_note: payload.evidence_note ?? null,
            change_kind: payload.change_kind ?? null,
            old_value: payload.old_value ?? null,
            new_value: payload.new_value ?? null,
            office_review_state: 'APPROVED',
            office_review_revision: 2,
            office_review_updated_at: '2026-11-27T09:00:00Z',
            origin_system: 'TAXPAY_SQL',
          };
          const rejectedRow = {
            inquiry_id: rejectInquiryId,
            original_reference: 'REF-7002',
            case_kind: 'CORRECTION_REVIEW',
            evidence_state: 'PENDING_EVIDENCE',
            created_at: '2026-11-26T12:00:00Z',
            reason: 'Wrong assessment circle recorded.',
            requested_outcome: 'Move to Circle-4.',
            evidence_note: null,
            change_kind: 'CIRCLE',
            old_value: 'Circle-1',
            new_value: 'Circle-4',
            office_review_state: 'REJECTED',
            office_review_revision: 2,
            office_review_updated_at: '2026-11-27T10:00:00Z',
            origin_system: 'TAXPAY_SQL',
          };
          const legacyRow = {
            inquiry_id: legacyInquiryId,
            original_reference: 'REF-7003',
            case_kind: 'CORRECTION_REVIEW',
            evidence_state: 'PENDING_EVIDENCE',
            created_at: '2026-11-20T10:00:00Z',
            reason: 'Historical pre-cutoff review.',
            requested_outcome: 'Verify historical circle record.',
            evidence_note: null,
            change_kind: null,
            old_value: null,
            new_value: null,
            office_review_state: 'APPROVER_CLOSED',
            office_review_revision: 4,
            office_review_updated_at: '2026-11-22T15:00:00Z',
            origin_system: 'TAXPAY_SQL',
          };
          savedRows.push(createdRow, rejectedRow, legacyRow);
          savedEvents.push(
            {
              inquiry_id: createdRow.inquiry_id,
              event_id: '00000000-0000-4000-8000-00000000e001',
              event_kind: 'TAXPAYER_SUBMISSION',
              revision: 1,
              action_code: 'SUBMITTED',
              actor_role: 'TAXPAYER',
              source_system: 'TAXPAY_SQL',
              previous_state: null,
              next_state: 'PENDING_OFFICER',
              reason: '',
              occurred_at: '2026-11-26T11:00:00Z',
            },
            {
              inquiry_id: createdRow.inquiry_id,
              event_id: '00000000-0000-4000-8000-00000000e002',
              event_kind: 'OFFICE_DECISION',
              revision: 2,
              action_code: 'APPROVE',
              actor_role: 'SUPER_ADMIN',
              source_system: 'OFFICE_SQL',
              previous_state: 'PENDING_OFFICER',
              next_state: 'APPROVED',
              reason: 'Verified against challan archive',
              occurred_at: '2026-11-27T09:00:00Z',
            },
            {
              inquiry_id: rejectInquiryId,
              event_id: '00000000-0000-4000-8000-00000000e003',
              event_kind: 'TAXPAYER_SUBMISSION',
              revision: 1,
              action_code: 'SUBMITTED',
              actor_role: 'TAXPAYER',
              source_system: 'TAXPAY_SQL',
              previous_state: null,
              next_state: 'PENDING_OFFICER',
              reason: '',
              occurred_at: '2026-11-26T12:00:00Z',
            },
            {
              inquiry_id: rejectInquiryId,
              event_id: '00000000-0000-4000-8000-00000000e004',
              event_kind: 'OFFICE_DECISION',
              revision: 2,
              action_code: 'REJECT',
              actor_role: 'SUPER_ADMIN',
              source_system: 'OFFICE_SQL',
              previous_state: 'PENDING_OFFICER',
              next_state: 'REJECTED',
              reason: 'Circle transfer document missing',
              occurred_at: '2026-11-27T10:00:00Z',
            },
            {
              inquiry_id: legacyInquiryId,
              event_id: '00000000-0000-4000-8000-00000000e005',
              event_kind: 'OFFICE_DECISION',
              revision: 4,
              action_code: 'APPROVER_CLOSE',
              actor_role: 'APPROVER',
              source_system: 'OFFICE_SQL',
              previous_state: 'REVIEWER_VERIFIED',
              next_state: 'APPROVER_CLOSED',
              reason: 'Historical approver closure',
              occurred_at: '2026-11-22T15:00:00Z',
            }
          );
          return route.fulfill({ status: 201, json: [createdRow], headers: corsHeaders });
        }
        return route.fulfill({ json: savedRows, headers: corsHeaders });
      }
      if (url.pathname === '/rest/v1/rpc/taxpay_correction_my_history') {
        if (requestOwnerId !== owner.id) return route.fulfill({ json: [], headers: corsHeaders });
        return route.fulfill({
          json: savedRows.length ? savedEvents : [],
          headers: corsHeaders,
        });
      }
      return route.fulfill({ json: [], headers: corsHeaders });
    });

    await page.goto(`/?action=corrections&lang=${language}`);
    await expect(page.getByTestId('received-payment-case-handoff')).toBeVisible();
    await expect(page.getByTestId('correction-original-reference')).toHaveValue('REF-7001');

    const textareas = page.locator('form textarea');
    await textareas.nth(0).fill('Assessment year recorded against wrong return period.');
    await textareas.nth(1).fill('Update assessment year attribution from 2025-26 to 2024-25.');
    await page.locator('form select').nth(1).selectOption('ASSESSMENT_YEAR');
    const changeInputs = page.locator('form input:not([data-testid="correction-original-reference"])');
    await changeInputs.nth(0).fill('2025-26');
    await changeInputs.nth(1).fill('2024-25');

    const submitBtn = page.getByRole('button', {
      name: tr('Save evidence-pending inquiry', 'প্রমাণের অপেক্ষায় থাকা অনুসন্ধান সংরক্ষণ করুন'),
    });
    const statusBanner = page.locator('form ~ [role="status"][aria-live="polite"]');
    await submitBtn.click();
    await expect(statusBanner).toContainText(
      tr(
        'No payment in your linked account matches this reference.',
        'আপনার সংযুক্ত অ্যাকাউন্টে এই রেফারেন্সের কোনো পরিশোধ পাওয়া যায়নি।'
      )
    );

    await submitBtn.click();
    await expect(statusBanner).toContainText(
      tr('Unable to save or load inquiry.', 'অনুসন্ধান সংরক্ষণ বা লোড সম্ভব নয়।')
    );

    await submitBtn.click();
    await expect(statusBanner).toContainText(
      tr('Inquiry saved.', 'অনুসন্ধান সংরক্ষিত।')
    );

    await page.reload();
    const row = page.getByTestId('authenticated-correction-register')
      .locator('tbody tr[data-clickable-row="true"]:visible, li.taxpay-mobile-table-card[role="button"]:visible')
      .filter({ hasText: 'REF-7001' })
      .first();
    await expect(row).toBeVisible();
    await row.click();

    const historyEvents = page.getByTestId('correction-history-events');
    await expect(historyEvents).toBeVisible();
    await expect(historyEvents).toContainText(tr('Inquiry submitted', 'অনুসন্ধান জমা হয়েছে'));
    await expect(historyEvents).toContainText(tr('Review approved', 'পর্যালোচনা অনুমোদিত'));
    await expect(historyEvents).toContainText(tr('Office Super Admin', 'অফিস সুপার অ্যাডমিন'));
    await expect(historyEvents).toContainText('Verified against challan archive');
    await page.getByRole('dialog').getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();

    // Direct Super Admin REJECT contract.
    const rejectedRow = page.getByTestId('authenticated-correction-register')
      .locator('tbody tr[data-clickable-row="true"]:visible, li.taxpay-mobile-table-card[role="button"]:visible')
      .filter({ hasText: 'REF-7002' })
      .first();
    await expect(rejectedRow).toBeVisible();
    await rejectedRow.click();
    await expect(historyEvents).toContainText(tr('Review rejected', 'পর্যালোচনা প্রত্যাখ্যাত'));
    await expect(historyEvents).toContainText(tr('Office Super Admin', 'অফিস সুপার অ্যাডমিন'));
    await expect(historyEvents).toContainText('Circle transfer document missing');
    await page.getByRole('dialog').getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();

    // Historical APPROVER_CLOSE actor label remains readable.
    const legacyRowLocator = page.getByTestId('authenticated-correction-register')
      .locator('tbody tr[data-clickable-row="true"]:visible, li.taxpay-mobile-table-card[role="button"]:visible')
      .filter({ hasText: 'REF-7003' })
      .first();
    await expect(legacyRowLocator).toBeVisible();
    await legacyRowLocator.click();
    await expect(historyEvents).toContainText(tr('Approver closed', 'অ্যাপ্রুভার বন্ধ করেছেন'));
    await expect(historyEvents).toContainText(tr('Office Approver', 'অফিস অ্যাপ্রুভার'));
    await page.getByRole('dialog').getByRole('button', { name: tr('Close modal', 'বন্ধ করুন'), exact: true }).click();

    // Owner separation: switching to a different authenticated UID must not read owner's inquiries.
    activeUser = otherOwner;
    await page.evaluate(({ key, other, token, exp }) => {
      localStorage.setItem(key, JSON.stringify({
        access_token: token,
        refresh_token: 'other-refresh',
        expires_at: exp,
        user: other,
      }));
    }, { key: storageKey, other: otherOwner, token: otherAccessToken, exp: expiresAt });
    await page.reload();
    await expect(page.locator('section[aria-labelledby="inquiry-history-title"]')).toContainText(
      tr('No correction inquiries for this account.', 'এই অ্যাকাউন্টে কোনো অনুসন্ধান নেই।')
    );
    await expect(page.getByText('REF-7001')).toHaveCount(0);
  });
}

for (const unreadCount of [0, 12] as const) {
  test(`Package 05 correction unread badge boundary (unreadCount=${unreadCount})`, async ({ page }, info) => {
    test.skip(process.env.VITE_RECIPIENT_NOTICE_FEED_ENABLED !== 'true', 'Requires recipient notice feed flag.');
    const isMobile = info.project.name.startsWith('mobile');
    const settings = {
      profileId: 'user2',
      capability,
      paymentSessionId,
      language: 'en' as const,
      selectedListId: null,
    };
    const notices = buildMultiCardFixture().map(item => ({
      ...item,
      isDismissed: false,
      dismissedAt: null as string | null,
    }));
    await page.addInitScript(s => {
      sessionStorage.setItem('taxpay-taxpayer-preview-user', s.profileId);
      sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify(s));
    }, settings);
    await page.route('**/auth/v1/user', route => route.fulfill({ status: 401, json: {} }));
    await page.route('**/functions/v1/taxpay-guest-beneficiaries', async route => {
      const input = route.request().postDataJSON() as Record<string, unknown>;
      const send = (data: unknown) => route.fulfill({ json: { success: true, data } });
      if (input.action === 'demo-settings' || input.action === 'demo-login') return send(settings);
      if (['received-notices-list', 'received-notices-unread', 'received-notice-state-list'].includes(String(input.action))) {
        return send({ items: notices, total: notices.length, offset: 0, limit: 100, hasMore: false });
      }
      if (['lists', 'people', 'payment-draft-list'].includes(String(input.action))) return send([]);
      if (input.action === 'open') return send({ active: true });
      return send(null);
    });
    await page.route('**/functions/v1/demo-story1-taxpay/**', async route => {
      const url = new URL(route.request().url());
      const send = (data: unknown) => route.fulfill({ json: { success: true, simulationOnly: true, data } });
      if (url.pathname.endsWith('/corrections/notices')) {
        return send({ items: [], unreadCount });
      }
      return send([]);
    });

    await page.goto('/?action=taxpayer_home&lang=en');
    await expect(page.getByTestId('received-payment-card-list')).toBeVisible();
    const badgeLocator = isMobile
      ? page.locator('[data-testid="unified-nav-notifications"] [aria-label="Unread notifications"], .citizen-header__notification [aria-label="Unread correction notifications"]')
      : page.locator('.taxpayer-reference-links [aria-label="Unread correction notifications"]');
    if (unreadCount === 0) {
      await expect(badgeLocator).toHaveCount(0);
    } else {
      await expect(badgeLocator).toHaveText('12');
      const badgeFontSize = await badgeLocator.evaluate(el => parseFloat(window.getComputedStyle(el).fontSize));
      expect(badgeFontSize).toBeGreaterThanOrEqual(14);
      if (isMobile) {
        const bellOverflow = await page.locator('[data-testid="unified-nav-notifications"], .citizen-header__notification').first().evaluate(el => el.scrollWidth - el.clientWidth);
        expect(bellOverflow).toBeLessThanOrEqual(2);
      }
    }
  });
}

import { expect, test, type Locator, type Page } from '@playwright/test';
import { USER1_FICTIONAL_TIN_PROFILE } from '../../src/data/user1FictionalTinProfile';

const AUTH_UID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const AUTH_EMAIL = 'taxpayer.rev15@example.test';
const INQUIRY_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const REQUEST_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PAYMENT_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const DRAFT_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const BENEFICIARY_LIST_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const BENEFICIARY_ID = '99999999-9999-4999-8999-999999999999';
const SESSION_ID = '00000000-0000-4000-8000-000000000777';
const CAPABILITY = 'A'.repeat(43);

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, prefer, x-client-info, x-taxpay-guest-capability',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

async function assertNoHorizontalOverflow(page: Page, context: string) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(m.scrollWidth, `${context}: overflow ${m.scrollWidth} > ${m.innerWidth}`).toBeLessThanOrEqual(m.innerWidth + 1);
}

async function assertFullTableContract(table: Locator, label: string) {
  await expect(table, `${label}: visible`).toBeVisible();
  const res = await table.evaluate((tbl) => {
    const cs = getComputedStyle(tbl);
    const ths = [...tbl.querySelectorAll('thead th')];
    const tds = [...tbl.querySelectorAll('tbody td')];
    const trs = [...tbl.querySelectorAll('tbody tr')];
    const badTh = ths.filter((th) => {
      const s = getComputedStyle(th);
      const first = th.matches(':first-child');
      const last = th.matches(':last-child');
      return s.fontSize !== '14px' || s.fontWeight !== '400' || s.backgroundColor !== 'rgb(255, 255, 255)' ||
        s.padding !== '12px 16px' || s.borderLeftWidth !== '0px' || s.borderRightWidth !== '0px' ||
        (first && (s.borderTopLeftRadius !== '12px' || s.borderBottomLeftRadius !== '12px')) ||
        (last && (s.borderTopRightRadius !== '12px' || s.borderBottomRightRadius !== '12px'));
    }).length;
    const badTd = tds.filter((td) => {
      const s = getComputedStyle(td);
      const first = td.matches(':first-child');
      const last = td.matches(':last-child');
      return s.fontSize !== '16px' || s.fontWeight !== '400' || s.padding !== '14px 16px' ||
        s.borderLeftWidth !== '0px' || s.borderRightWidth !== '0px' ||
        (first && (s.borderTopLeftRadius !== '12px' || s.borderBottomLeftRadius !== '12px')) ||
        (last && (s.borderTopRightRadius !== '12px' || s.borderBottomRightRadius !== '12px'));
    }).length;
    const badTr = trs.filter((tr) => getComputedStyle(tr).backgroundColor !== 'rgb(255, 255, 255)').length;
    const amountCells = [...tbl.querySelectorAll('tbody td[data-column-key="amount"], tbody td.text-right')];
    const badAmountAlign = amountCells.filter((c) => getComputedStyle(c).textAlign !== 'right').length;
    const smallBtns = [...tbl.querySelectorAll('tbody button, tbody a[role="button"], tbody label')]
      .filter((b) => b.getBoundingClientRect().height > 0 && Math.round(b.getBoundingClientRect().height) < 44).length;
    return {
      borderCollapse: cs.borderCollapse,
      borderSpacing: cs.borderSpacing,
      thCount: ths.length,
      tdCount: tds.length,
      badTh,
      badTd,
      badTr,
      badAmountAlign,
      smallBtns,
    };
  });
  expect(res.borderCollapse, `${label}: border-collapse`).toBe('separate');
  expect(res.borderSpacing, `${label}: border-spacing`).toBe('0px 8px');
  expect(res.thCount, `${label}: has header cells`).toBeGreaterThan(0);
  expect(res.badTh, `${label}: invalid th cells`).toBe(0);
  if (res.tdCount > 0) {
    expect(res.badTd, `${label}: invalid td cells`).toBe(0);
    expect(res.badTr, `${label}: invalid tr background`).toBe(0);
    expect(res.badAmountAlign, `${label}: amount cells right-aligned`).toBe(0);
  }
  expect(res.smallBtns, `${label}: table controls >= 44px`).toBe(0);
}

async function assertModalBoundariesEscape(page: Page, label: string, opener: () => Promise<void>) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await opener();
  const dialog = page.locator('.taxpay-modal[role="dialog"]').last();
  await expect(dialog, `${label}: opens`).toBeVisible();
  for (const w of [320, 649, 650, 651]) {
    const h = w === 320 ? 568 : 740;
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(40);
    const m = await dialog.evaluate((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const closeBtn = el.querySelector('.taxpay-modal__close')?.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        tl: cs.borderTopLeftRadius,
        bl: cs.borderBottomLeftRadius,
        closeH: closeBtn ? Math.round(closeBtn.height) : 0,
        scrollWidth: document.documentElement.scrollWidth,
      };
    });
    expect(m.scrollWidth, `${label} @ ${w}: no overflow`).toBeLessThanOrEqual(w + 1);
    expect(m.left).toBeGreaterThanOrEqual(-1);
    expect(m.right).toBeLessThanOrEqual(w + 1);
    expect(m.top).toBeGreaterThanOrEqual(-1);
    expect(m.bottom).toBeLessThanOrEqual(h + 2);
    expect(m.closeH).toBeGreaterThanOrEqual(44);
    if (w <= 650) {
      expect(m.tl).toBe('18px');
      expect(m.bl).toBe('0px');
    } else {
      expect(m.tl).toBe('24px');
      expect(m.bl).toBe('24px');
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.taxpay-modal[role="dialog"]'), `${label}: closes on Escape`).toHaveCount(0);
}

function buildStoryPayment(id: string, payerTin = '577935451798', beneficiaryTin = '123456789012') {
  const createdAt = '2026-10-15T08:30:00.000Z';
  const challanNo = 'CH-REV15-' + id.slice(0, 6).toUpperCase();
  const items = [{
    headId: 1,
    economicCode: '1111101',
    headNameEn: 'Tax with Return',
    taxAmount: 1500,
    penaltyAmount: 0,
    surchargeAmount: 0,
    interestAmount: 0,
    totalAmount: 1500,
  }];
  return {
    id,
    service: 'TAX_WITH_RETURN',
    amountMinor: 150000,
    status: 'SIMULATED_SUCCESS',
    createdAt,
    details: {
      receiptReference: challanNo,
      challanNo,
      payerName: 'Tariqul Islam',
      payerTin,
      payerMode: 'OTHER',
      taxpayerName: 'Karim Traders',
      taxpayerTin: beneficiaryTin,
      assessmentYear: '2026-2027',
      taxZone: 'Zone-11',
      taxCircle: 'Circle-245',
      paymentMethod: 'BKASH',
      forSelf: false,
      lines: items,
      receiptSnapshot: {
        id,
        paymentTransactionId: id,
        challanNo,
        tokenNumber: 'SIM-' + id.slice(0, 8),
        paymentCategory: 'TAX_WITH_RETURN',
        assessmentYear: '2026-2027',
        payerName: 'Tariqul Islam',
        payerTin,
        taxpayerName: 'Karim Traders',
        taxpayerTin: beneficiaryTin,
        isRepresentativePayment: true,
        taxZone: 'Zone-11',
        taxCircle: 'Circle-245',
        items,
        totalAmount: 1500,
        paymentMethod: 'BKASH',
        gatewayTransactionId: 'SIM-TXN-' + id,
        treasuryStatus: 'GATEWAY_SUCCESS',
        taxCreditStatus: 'PENDING_RECONCILIATION',
        createdAt,
        completedAt: createdAt,
        isSimulatedDemo: true,
      },
    },
  };
}

async function seedPreviewUserSession(
  page: Page,
  profileId: 'user1' | 'user2' = 'user1',
  options: {
    registration?: typeof USER1_FICTIONAL_TIN_PROFILE | null;
    language?: 'en' | 'bn';
    drafts?: Array<Record<string, unknown>>;
    draftsFailFirst?: boolean;
    correctionNotices?: Array<Record<string, unknown>>;
    previewCorrections?: Array<Record<string, unknown>>;
    authorizations?: Array<Record<string, unknown>>;
    storyPayments?: Array<ReturnType<typeof buildStoryPayment>>;
    storyNotices?: Array<Record<string, unknown>>;
  } = {},
) {
  let lang = options.language ?? 'en';
  let draftAttempts = 0;
  const now = '2026-11-01T10:00:00.000Z';
  const defaultLists = [{ id: '00000000-0000-4000-8000-000000000101', name: 'Clients', created_at: now }];
  const defaultPeople = [
    {
      id: '00000000-0000-4000-8000-000000000201',
      list_id: defaultLists[0].id,
      tin: '123456789012',
      display_name: 'Karim Traders',
      tag: 'clients',
      relationship: null,
      other_label: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      list_id: defaultLists[0].id,
      tin: '222222222222',
      display_name: 'Amina Begum',
      tag: 'others',
      relationship: null,
      other_label: 'Advisor',
      created_at: now,
      updated_at: now,
    },
  ];

  await page.addInitScript(({ pid, cap, sid, initLang }) => {
    sessionStorage.setItem('taxpay-taxpayer-preview-user', pid);
    sessionStorage.setItem('korbritto.demo-profile-session.v1', JSON.stringify({
      profileId: pid,
      capability: cap,
      paymentSessionId: sid,
      selectedListId: null,
      language: initLang,
    }));
    sessionStorage.setItem('taxpay-story1-session-id', sid);
    sessionStorage.setItem('taxpay-guest-story-payment', 'true');
  }, { pid: profileId, cap: CAPABILITY, sid: SESSION_ID, initLang: lang });

  await page.route('https://nbr-taxpay-test.invalid/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    if (req.method() === 'OPTIONS') {
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: {} });
    }
    if (p.endsWith('/auth/v1/user')) {
      return route.fulfill({ status: 401, headers: CORS_HEADERS, json: { message: 'No session' } });
    }
    if (p.endsWith('/functions/v1/taxpay-guest-beneficiaries')) {
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      const action = body.action as string;
      if (action === 'demo-settings') {
        if (body.key === 'language' && (body.value === 'en' || body.value === 'bn')) lang = body.value;
        return route.fulfill({
          status: 200,
          headers: CORS_HEADERS,
          json: { success: true, data: { language: lang, selectedListId: null, paymentSessionId: SESSION_ID } },
        });
      }
      if (action === 'demo-registration') {
        const reg = options.registration;
        return route.fulfill({
          status: 200,
          headers: CORS_HEADERS,
          json: {
            success: true,
            data: reg ? { accountId: profileId, tin: reg.tin, profile: reg, revision: 1, updatedAt: now } : null,
          },
        });
      }
      if (action === 'payment-draft-list') {
        draftAttempts += 1;
        if (options.draftsFailFirst && draftAttempts === 1) {
          return route.fulfill({ status: 500, headers: CORS_HEADERS, json: { success: false } });
        }
        return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: options.drafts ?? [] } });
      }
      if (action === 'open') {
        return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: { active: true } } });
      }
      if (action === 'lists') {
        return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: defaultLists } });
      }
      if (action === 'people') {
        return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: defaultPeople } });
      }
      if (action === 'preview-corrections-list') {
        return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: options.previewCorrections ?? [] } });
      }
      if (action === 'preview-correction-notices-list') {
        return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: options.correctionNotices ?? [] } });
      }
      if (action === 'received-notices-unread' || action === 'received-notices-list') {
        const offset = Number(body.offset ?? 0);
        const limit = Number(body.limit ?? 100);
        return route.fulfill({
          status: 200,
          headers: CORS_HEADERS,
          json: { success: true, data: { items: [], total: 0, offset, limit, hasMore: false } },
        });
      }
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: [] } });
    }
    if (p.endsWith('/rest/v1/sim_payment_users')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: {
          id: profileId,
          role_code: 'TAXPAYER_INDIVIDUAL',
          name_en: profileId === 'user2' ? 'Sabina Yasmin' : 'Tariqul Islam',
          name_bn: profileId === 'user2' ? 'সাবিনা ইয়াসমিন' : 'তারিকুল ইসলাম',
          focus_en: 'Individual taxpayer',
          focus_bn: 'ব্যক্তি করদাতা',
          tin_stub: profileId === 'user2' ? '222222222222' : '577935451798',
          jurisdiction_label: 'Circle-245',
        },
      });
    }
    if (p.endsWith('/rest/v1/sim_tax_service_records')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: [{
          record_id: 'REC-001',
          user_id: profileId,
          service_code: 'TAX_WITH_RETURN',
          assessment_year: '2026-27',
          amount_minor: 150000,
          record_state: 'SIMULATED',
          participant_role: 'PAYER',
          related_user_id: null,
          recorded_at: now,
          simulation_only: true,
        }],
      });
    }
    if (p.endsWith('/functions/v1/demo-story1-taxpay/corrections/notices')) {
      const notices = options.correctionNotices ?? [];
      const unreadCount = notices.filter((n) => n.isRead === false).length;
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: { success: true, simulationOnly: true, data: { items: notices, unreadCount } },
      });
    }
    if (p.endsWith('/functions/v1/demo-story1-taxpay/corrections')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: { success: true, simulationOnly: true, data: options.previewCorrections ?? [] },
      });
    }
    if (p.endsWith('/functions/v1/demo-story1-taxpay/authorizations')) {
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: options.authorizations ?? [] } });
    }
    if (p.endsWith('/functions/v1/demo-story1-taxpay/profile-history')) {
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, simulationOnly: true, data: [] } });
    }
    if (p.endsWith('/functions/v1/demo-story1-taxpay/profile')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: {
          success: true,
          simulationOnly: true,
          data: {
            profile: { userId: profileId, roleCode: 'TAXPAYER_INDIVIDUAL', nameEn: 'Tariqul Islam', nameBn: 'তারিকুল ইসলাম', focusEn: 'Individual taxpayer', focusBn: 'ব্যক্তি করদাতা', tinStub: '577935451798', jurisdictionLabel: 'Circle-245' },
            records: [{
              userId: profileId,
              recordId: 'REC-001',
              serviceCode: 'TAX_WITH_RETURN',
              state: 'SIMULATED',
              amountMinor: 150000,
              assessmentYear: '2026-2027',
              recordedAt: now,
              participantRole: 'PAYER',
              relatedUserId: null,
            }],
          },
        },
      });
    }
    if (p.endsWith('/functions/v1/demo-story1-taxpay/notifications')) {
      const p1 = (options.storyPayments ?? [buildStoryPayment(PAYMENT_ID)])[0];
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: {
          success: true,
          simulationOnly: true,
          data: options.storyNotices ?? [{ id: 'evt-1', paymentId: p1.id, type: 'SIMULATED_PAYMENT_SUCCESS', createdAt: p1.createdAt }],
        },
      });
    }
    if (p.endsWith('/functions/v1/demo-story1-taxpay/payments')) {
      const items = (options.storyPayments ?? [buildStoryPayment(PAYMENT_ID)]).map((sp) => ({
        id: sp.id, service: sp.service, amountMinor: sp.amountMinor, status: sp.status, createdAt: sp.createdAt,
      }));
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, simulationOnly: true, data: { items, total: items.length } } });
    }
    if (p.includes('/functions/v1/demo-story1-taxpay/payments/')) {
      const sp = (options.storyPayments ?? [buildStoryPayment(PAYMENT_ID)])[0];
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: {
          success: true,
          simulationOnly: true,
          data: {
            id: sp.id,
            status: sp.status,
            createdAt: sp.createdAt,
            data: { origin: 'TAXPAY_UI', service: sp.service, amountMinor: sp.amountMinor, details: sp.details },
          },
        },
      });
    }
    if (p.endsWith('/functions/v1/taxpay-recipient-notices')) {
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: { cards: [] } } });
    }
    return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { success: true, data: [] } });
  });
}

async function mountMockedAuthEnvironment(page: Page) {
  let userMeta: Record<string, unknown> = {
    taxpay_display_name: 'Tariq Auth',
    taxpay_language: 'en',
    taxpay_in_app_notifications: true,
  };
  const now = '2026-11-01T10:00:00.000Z';
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const claims = Buffer.from(JSON.stringify({ sub: AUTH_UID, aud: 'authenticated', exp: expiresAt })).toString('base64url');
  const accessToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${claims}.rev15sig`;

  const makeUserObj = () => ({
    id: AUTH_UID,
    aud: 'authenticated',
    role: 'authenticated',
    email: AUTH_EMAIL,
    app_metadata: { provider: 'email' },
    email_confirmed_at: '2026-01-01T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
    user_metadata: userMeta,
  });

  await page.addInitScript(({ user, token, exp }) => {
    localStorage.setItem('sb-nbr-taxpay-test-auth-token', JSON.stringify({
      access_token: token,
      refresh_token: 'synthetic-refresh-rev15',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: exp,
      user,
    }));
    sessionStorage.setItem('sohojkor.verified-auth-welcome.v1', user.id);
  }, { user: makeUserObj(), token: accessToken, exp: expiresAt });

  await page.route('https://nbr-taxpay-test.invalid/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const method = req.method();
    const prefer = (req.headers()['prefer'] || '').toLowerCase();
    const isCountHead = method === 'HEAD' || prefer.includes('count=exact');

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: {} });
    }

    if (p.endsWith('/auth/v1/user')) {
      if (method === 'PUT') {
        const body = (req.postDataJSON() ?? {}) as { data?: Record<string, unknown> };
        userMeta = { ...userMeta, ...(body.data ?? {}) };
      }
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: makeUserObj() });
    }

    if (p.endsWith('/rest/v1/rpc/sim_my_taxpayer_profile')) {
      return route.fulfill({
        status: 400,
        headers: CORS_HEADERS,
        json: { code: 'P0001', message: 'No approved synthetic profile binding' },
      });
    }

    if (p.endsWith('/rest/v1/rpc/taxpay_claim_story1_session') || p.endsWith('/rest/v1/rpc/taxpay_claim_walkin_payer_payments')) {
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: 0 });
    }

    if (p.endsWith('/rest/v1/rpc/taxpay_my_story1_payments')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: {
          page: 1,
          total: 1,
          items: [{
            id: PAYMENT_ID,
            service: 'TAX_WITH_RETURN',
            amountMinor: 250000,
            status: 'SIMULATED_SUCCESS',
            createdAt: now,
            details: {
              challanNo: 'CH-AUTH-001',
              payerName: 'Tariq Auth',
              payerTin: '577935451798',
              taxpayerName: 'Beneficiary One',
              taxpayerTin: '123456789012',
              assessmentYear: '2026-2027',
              paymentMethod: 'BKASH',
              forSelf: false,
              items: [{ economicCode: '1111101', headNameEn: 'Tax with Return', amount: 2500, surcharge: 0, totalAmount: 2500 }],
              allocationItems: [{
                allocationId: 'alloc-auth-1',
                taxpayerName: 'Beneficiary One',
                taxpayerTin: '123456789012',
                paymentServiceEn: 'Tax with Return',
                paymentServiceBn: 'রিটার্নসহ কর',
                assessmentYear: '2026-2027',
                economicCode: '1111101',
                amountMinor: 250000,
              }],
            },
          }],
        },
      });
    }

    if (p.endsWith('/rest/v1/rpc/taxpay_correction_my_history')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: [{
          inquiry_id: INQUIRY_ID,
          event_id: 'evt-corr-1',
          event_kind: 'SYSTEM',
          revision: 1,
          action_code: 'SUBMITTED',
          actor_role: 'TAXPAYER',
          source_system: 'TAXPAY_SQL',
          previous_state: null,
          next_state: 'PENDING_OFFICER',
          reason: 'Initial filing year fix.',
          occurred_at: now,
        }],
      });
    }

    if (p.endsWith('/rest/v1/rpc/taxpay_claim_office_corrections')) {
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: 0 });
    }

    if (p.endsWith('/rest/v1/rpc/taxpay_account_received_payment_notices')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: { items: [], total: 0, offset: 0, limit: 20, hasMore: false },
      });
    }

    if (p.endsWith('/rest/v1/rpc/taxpay_account_received_payment_certificate')) {
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: null });
    }

    if (p.endsWith('/rest/v1/taxpay_payment_requests')) {
      if (isCountHead) return route.fulfill({ status: 200, headers: { ...CORS_HEADERS, 'content-range': '0-0/1' }, body: '' });
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: [{
          id: REQUEST_ID,
          owner_uid: AUTH_UID,
          category: 'TAX_WITH_RETURN',
          assessment_year: '2026-2027',
          amount_minor: 180000,
          request_status: 'SUBMITTED_FOR_REVIEW',
          financial_receipt_status: 'UNVERIFIED',
          tax_credit_status: 'UNVERIFIED',
          submitted_at: now,
        }],
      });
    }

    if (p.endsWith('/rest/v1/taxpay_account_payment_form_drafts') || p.endsWith('/rest/v1/taxpay_payment_drafts')) {
      if (isCountHead) return route.fulfill({ status: 200, headers: { ...CORS_HEADERS, 'content-range': '0-0/1' }, body: '' });
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: [{
          id: DRAFT_ID,
          owner_uid: AUTH_UID,
          service: 'OTHER_TAX_PAYMENT',
          category: 'OTHER_TAX_PAYMENT',
          assessment_year: '2026-2027',
          revision: 1,
          created_at: now,
          updated_at: now,
          form_payload: {
            unifiedFlowVersion: 5,
            forSelf: true,
            taxpayerName: 'Tariq Auth',
            taxpayerTin: '577935451798',
            assessmentYear: '2026-2027',
            items: [{ economicCode: '1111101', headNameEn: 'Tax with Return', amountMinor: 100000 }],
          },
        }],
      });
    }

    if (p.endsWith('/rest/v1/taxpay_in_app_notifications')) {
      if (isCountHead) return route.fulfill({ status: 200, headers: { ...CORS_HEADERS, 'content-range': '0-0/1' }, body: '' });
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: [{
          id: 'notif-1',
          recipient_uid: AUTH_UID,
          request_id: REQUEST_ID,
          event_id: 'evt-notif-1',
          message_code: 'CORRECTION_MAKER_ACKNOWLEDGED',
          correction_inquiry_id: INQUIRY_ID,
          correction_decision_id: 'dec-1',
          is_read: false,
          created_at: now,
        }],
      });
    }

    if (p.endsWith('/rest/v1/taxpay_correction_inquiries')) {
      if (isCountHead) return route.fulfill({ status: 200, headers: { ...CORS_HEADERS, 'content-range': '0-0/1' }, body: '' });
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: [{
          inquiry_id: INQUIRY_ID,
          requester_uid: AUTH_UID,
          original_reference: 'CH-AUTH-001',
          case_kind: 'CORRECTION_REVIEW',
          evidence_state: 'PENDING_EVIDENCE',
          created_at: now,
          reason: 'Incorrect assessment year filed earlier.',
          requested_outcome: 'Update assessment year to 2026-2027.',
          evidence_note: 'Attached challan',
          change_kind: 'ASSESSMENT_YEAR',
          old_value: '2025-2026',
          new_value: '2026-2027',
          office_review_state: 'PENDING_OFFICER',
          office_review_revision: 1,
          office_review_updated_at: now,
          origin_system: 'TAXPAY_SQL',
        }],
      });
    }

    if (p.endsWith('/rest/v1/taxpay_beneficiary_lists')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: [{ id: BENEFICIARY_LIST_ID, owner_uid: AUTH_UID, name: 'Family', created_at: now }],
      });
    }

    if (p.endsWith('/rest/v1/taxpay_beneficiaries')) {
      return route.fulfill({
        status: 200,
        headers: CORS_HEADERS,
        json: [{
          id: BENEFICIARY_ID,
          owner_uid: AUTH_UID,
          list_id: BENEFICIARY_LIST_ID,
          tin: '123456789012',
          display_name: 'Beneficiary One',
          tag: 'friends_family',
          relationship: 'parent',
          other_label: null,
          created_at: now,
          updated_at: now,
        }],
      });
    }

    return route.fulfill({ status: 200, headers: CORS_HEADERS, json: [] });
  });
}

test.describe('Rev15 Mocked-Backend Preview States — P2-11, P2-12 (#taxpay-demo-language), Drafts, Beneficiaries, Certificates & Registers', () => {
  test.beforeEach(({ }, info) => {
    test.skip(
      !process.env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_DISABLED === 'true',
      'Requires mocked Supabase public backend URL env (VITE_SUPABASE_DISABLED=false).',
    );
    void info;
  });

  test('P2-11 User1 24-field account_profile EN/BN + Copy TIN >=44x44 + CSV + User2 toggle & P2-12 #taxpay-demo-language', async ({ page }, info) => {
    await page.addInitScript(() => {
      try {
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async () => undefined },
          configurable: true,
        });
      } catch { /* clipboard already defined */ }
    });
    await seedPreviewUserSession(page, 'user1', { registration: USER1_FICTIONAL_TIN_PROFILE });

    for (const lang of ['en', 'bn'] as const) {
      await page.goto(`/?action=account_profile&lang=${lang}`);
      const root = page.getByTestId('user1-taxpayer-profile');
      await expect(root).toBeVisible();
      await expect(page.getByTestId('user1-profile-tin')).toBeVisible();
      const fieldKeys = await root.locator('[data-profile-field]').evaluateAll((els) =>
        els.filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.getAttribute('data-profile-field')),
      );
      expect(new Set(fieldKeys).size, `User1 ${lang}: 24 distinct profile fields`).toBe(24);
      await assertNoHorizontalOverflow(page, `User1 profile ${lang} (${info.project.name})`);
    }

    await page.goto('/?action=account_profile&lang=en');
    const copyTin = page.getByRole('button', { name: 'Copy TIN' });
    await expect(copyTin).toBeVisible();
    const copyBox = await copyTin.boundingBox();
    expect(Math.round(copyBox!.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(copyBox!.height)).toBeGreaterThanOrEqual(44);
    await copyTin.click();
    await expect(page.getByRole('button', { name: 'Copied TIN' })).toBeVisible();

    const downloadBtn = page.getByRole('button', { name: 'Download profile' });
    const dlBox = await downloadBtn.boundingBox();
    expect(Math.round(dlBox!.height)).toBeGreaterThanOrEqual(44);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloadBtn.click(),
    ]);
    expect(download.suggestedFilename()).toBe('Sohojkor-user1-profile.csv');

    // User2 unlinked registration toggle + P2-12 #taxpay-demo-language on AccountCenter
    await seedPreviewUserSession(page, 'user2', { registration: null });
    await page.goto('/?action=account_profile&lang=en');
    await expect(page.getByTestId('registration-not-linked')).toBeVisible();
    const hiddenBefore = await page.locator('[data-profile-field].hidden').count();
    expect(hiddenBefore, 'User2 hides unavailable fields initially').toBeGreaterThan(0);
    const toggleBtn = page.getByRole('button', { name: 'Show unavailable registration fields' });
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    await toggleBtn.click();
    await expect(page.getByRole('button', { name: 'Hide unavailable registration fields' })).toHaveAttribute('aria-expanded', 'true');
    expect(await page.locator('[data-profile-field].hidden').count()).toBe(0);

    await page.goto('/?action=account_settings&lang=en');
    const demoLangSelect = page.locator('#taxpay-demo-language');
    await expect(demoLangSelect).toBeVisible();
    await demoLangSelect.selectOption('bn');
    await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang', 'bn');
  });

  test('DashboardPaymentDrafts (empty, error/retry, populated + table & #modal-1) and PaymentDetailView receipt', async ({ page }, info) => {
    const sampleDraft = {
      id: DRAFT_ID,
      service: 'OTHER_TAX_PAYMENT',
      revision: 2,
      created_at: '2026-11-01T09:00:00.000Z',
      updated_at: '2026-11-01T09:30:00.000Z',
      form_payload: {
        unifiedFlowVersion: 5,
        forSelf: true,
        taxpayerName: 'Tariqul Islam',
        taxpayerTin: '577935451798',
        assessmentYear: '2026-2027',
        items: [{ economicCode: '1111101', headNameEn: 'Tax with Return', amountMinor: 250000 }],
      },
    };

    // 1. Empty state (click Drafts tab in Follow-ups)
    await seedPreviewUserSession(page, 'user1', { drafts: [] });
    await page.goto('/?action=taxpayer_home&lang=en');
    await page.getByRole('group', { name: 'Follow-up type' }).getByRole('button', { name: /Drafts/i }).click();
    await expect(page.getByTestId('dashboard-drafts-empty')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Dashboard drafts empty');

    // 2. Error -> Refresh -> Populated table/cards + #modal-1
    await seedPreviewUserSession(page, 'user1', { drafts: [sampleDraft], draftsFailFirst: true });
    await page.goto('/?action=taxpayer_home&lang=en');
    await page.getByRole('group', { name: 'Follow-up type' }).getByRole('button', { name: /Drafts/i }).click();
    await expect(page.getByTestId('dashboard-payment-drafts').getByRole('alert')).toBeVisible();
    await page.getByTestId('dashboard-payment-drafts').getByRole('button', { name: 'Refresh' }).click();

    if (info.project.name === 'desktop-1280') {
      const draftTable = page.getByTestId('dashboard-draft-table');
      await assertFullTableContract(draftTable, 'DashboardPaymentDrafts');
      await draftTable.locator('tbody tr').first().click();
    } else {
      const cards = page.getByTestId('dashboard-draft-cards');
      await expect(cards).toBeVisible();
      await cards.getByRole('button').first().click();
    }

    const draftModal = page.locator('.taxpay-modal[role="dialog"]').last();
    await expect(draftModal).toBeVisible();
    await expect(draftModal.getByRole('button', { name: 'Continue' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);

    // 3. PaymentDetailView receipt modal + preserved .receipt-view__financial-table (desktop)
    await page.goto(`/?action=payment_details&transactionId=${PAYMENT_ID}&returnTo=history&demoUser=user1&lang=en`);
    const receiptModal = page.locator('.taxpay-modal.receipt-modal[role="dialog"]').last();
    await expect(receiptModal).toBeVisible();
    await expect(receiptModal.locator('.receipt-view__paper')).toBeVisible();
    if (info.project.name === 'desktop-1280') {
      await expect(receiptModal.locator('.receipt-view__financial-table')).toBeVisible();
      expect(await receiptModal.locator('.receipt-view__financial-table').evaluate((t) => getComputedStyle(t).borderCollapse)).toBe('collapse');
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);
  });

  test('Beneficiaries table + BeneficiaryProfile + CertificatesView populated table & nested #modal-1/#modal-2', async ({ page }, info) => {
    await seedPreviewUserSession(page, 'user1', { registration: USER1_FICTIONAL_TIN_PROFILE });

    // 1. Beneficiaries unified table & BeneficiaryProfile
    await page.goto('/?action=beneficiaries&lang=en');
    if (info.project.name === 'desktop-1280') {
      const benTable = page.locator('table.taxpay-unified-table').first();
      await assertFullTableContract(benTable, 'Beneficiaries');
      const selectAllH = await page.locator('.beneficiary-directory__header-select').first().boundingBox();
      expect(Math.round(selectAllH!.height), 'Beneficiaries select-all label >= 44px').toBeGreaterThanOrEqual(44);
      await page.locator('#beneficiary-profile-link-00000000-0000-4000-8000-000000000201').click();
    } else {
      await page.getByTestId('beneficiary-directory-mobile').getByRole('link', { name: /Open profile for Karim Traders/i }).click();
    }

    await expect(page.getByTestId('beneficiary-profile')).toBeVisible();
    await expect(page.getByTestId('beneficiary-chronological-timeline')).toBeVisible();
    await assertNoHorizontalOverflow(page, `BeneficiaryProfile (${info.project.name})`);
    await page.getByRole('button', { name: /View original record|View details/i }).first().click();
    await expect(page.locator('.taxpay-modal.receipt-modal[role="dialog"]').last()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Back to beneficiaries' }).click();
    await expect(page.getByTestId('beneficiary-records')).toBeVisible();

    // 2. CertificatesView (mounts on user2; user1 opens User1DemoExperience on certificates)
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await seedPreviewUserSession(page, 'user2', { registration: null });
    await page.goto('/?action=certificates&demoUser=user2&lang=en');
    if (info.project.name === 'desktop-1280') {
      const certTable = page.getByTestId('account-certificate-payment-table');
      await assertFullTableContract(certTable, 'CertificatesView');
      await certTable.locator('tbody tr').first().click();
    } else {
      const certCards = page.getByTestId('account-certificate-payment-cards');
      await expect(certCards).toBeVisible();
      await certCards.getByRole('button').first().click();
    }
    const certDetail = page.locator('.taxpay-modal.receipt-modal[role="dialog"]').last();
    await expect(certDetail).toBeVisible();
    if (info.project.name === 'desktop-1280') {
      await expect(certDetail.locator('.receipt-view__financial-table')).toBeVisible();
      expect(await certDetail.locator('.receipt-view__financial-table').evaluate((t) => getComputedStyle(t).borderCollapse)).toBe('collapse');
    }
    await page.keyboard.press('Escape');

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'View summary', exact: true }).click();
    const summaryModal = page.locator('.taxpay-modal.certificate-summary-modal[role="dialog"]').last();
    await expect(summaryModal).toBeVisible();
    await expect(summaryModal.getByTestId('certificate-summary-document')).toBeVisible();
    const summaryContainer = info.project.name === 'desktop-1280'
      ? summaryModal.getByTestId('certificate-summary-table')
      : summaryModal.getByTestId('certificate-summary-mobile');
    await summaryContainer.getByRole('button', { name: /View payment (certificate|details)/i }).first().click();
    await expect(page.locator('.taxpay-modal.receipt-modal[role="dialog"]').last()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(summaryModal).toBeVisible();
  });

  test('Uncovered preview modals & tables: DemoServiceRecordsPanel, SessionPaymentNotifications, CorrectionRequests, PreviewCorrectionNotifications, RecoveredStoryHistory & Beneficiaries CRUD modals', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'Consolidated register + modal audit runs on desktop-1280');
    test.setTimeout(90_000);
    const now = '2026-11-01T10:00:00.000Z';

    // Use user2 so /?action=ledger, notifications, corrections, history render the standard preview screens
    await seedPreviewUserSession(page, 'user2', {
      registration: null,
      previewCorrections: [{
        id: '00000000-0000-4000-8000-000000000901',
        paymentId: PAYMENT_ID,
        originalReference: 'CH-REV15-111111',
        caseKind: 'CORRECTION_REVIEW',
        status: 'RECORDED',
        createdAt: now,
        currentAY: '2026-2027',
        proposedAY: '2025-2026',
        currentCircle: 'Circle-245',
        proposedCircle: 'Circle-246',
        currentHeadCode: '1111101',
        proposedHeadCode: '1111102',
        reason: 'Correction of assessment year.',
        officeSyncState: 'ACKNOWLEDGED',
        reviewState: 'PENDING_OFFICER',
        allocationIndex: 0,
        allocationId: 'allocation:1',
      }],
      correctionNotices: [{
        eventId: 'cn-1',
        requestId: '00000000-0000-4000-8000-000000000901',
        reference: 'CH-REV15-111111',
        code: 'MAKER_ACKNOWLEDGED',
        createdAt: now,
        detail: 'Officer acknowledged your correction review.',
        isRead: false,
      }],
    });

    // 1. DemoServiceRecordsPanel on ?action=ledger
    await page.goto('/?action=ledger&lang=en');
    const serviceRegTable = page.getByTestId('taxpay-service-record-register').locator('table.taxpay-unified-table');
    await assertFullTableContract(serviceRegTable, 'DemoServiceRecordsPanel');
    await assertModalBoundariesEscape(page, 'DemoServiceRecordsPanel#modal-1', async () => {
      await serviceRegTable.locator('tbody tr').first().click();
    });

    // 3. SessionPaymentNotifications on ?action=notifications
    await page.goto('/?action=notifications&lang=en');
    const sessionTable = page.getByTestId('session-payment-table');
    await assertFullTableContract(sessionTable, 'SessionPaymentNotifications');
    await assertModalBoundariesEscape(page, 'SessionPaymentNotifications#modal-1', async () => {
      await sessionTable.locator('tbody tr').first().click();
    });

    // 4. CorrectionRequests table & #modal-1
    await page.goto('/?action=corrections&lang=en');
    const corrTable = page.getByTestId('preview-correction-table');
    await assertFullTableContract(corrTable, 'CorrectionRequests');
    await assertModalBoundariesEscape(page, 'CorrectionRequests#modal-1', async () => {
      await corrTable.locator('tbody tr').first().click();
    });

    // 5. RecoveredStoryHistory table & #modal-1
    await page.goto('/?action=history&lang=en');
    const recoveredTable = page.getByTestId('recovered-story-payments');
    await assertFullTableContract(recoveredTable, 'RecoveredStoryHistory');
    await assertModalBoundariesEscape(page, 'RecoveredStoryHistory#modal-1', async () => {
      await recoveredTable.locator('tbody tr').first().click();
    });

    // 6. Beneficiaries CRUD modals (#modal-2, #modal-6, #modal-8, #modal-3, #modal-3b, #modal-7)
    await page.goto('/?action=beneficiaries&lang=en');
    await expect(page.getByTestId('beneficiary-records')).toBeVisible();
    await assertModalBoundariesEscape(page, 'Beneficiaries#modal-2 (Create list)', async () => {
      await page.getByRole('button', { name: 'Create list' }).first().click();
    });
    await assertModalBoundariesEscape(page, 'Beneficiaries#modal-6 (Edit beneficiary)', async () => {
      await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    });

    // Nested #modal-8 Delete beneficiary -> Escape closes child (#modal-8) returning to parent (#modal-6), second Escape closes parent
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    await page.getByRole('button', { name: 'Delete beneficiary' }).click();
    await expect(page.locator('.taxpay-modal[role="dialog"]').last()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);

    // #modal-3 Edit list -> nested #modal-3b Delete list
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page.locator('#beneficiary-list').click();
    await page.getByRole('button', { name: 'Edit Clients' }).click();
    await expect(page.locator('.taxpay-modal[role="dialog"]').last()).toBeVisible();
    await page.getByRole('button', { name: 'Delete list' }).click();
    await expect(page.locator('.taxpay-modal[role="dialog"]').last()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);

    // #modal-7 Bulk remove
    await page.locator('label:has(#beneficiary-select-00000000-0000-4000-8000-000000000201)').click();
    await page.getByTestId('beneficiary-bulk-more').locator('summary').click();
    await assertModalBoundariesEscape(page, 'Beneficiaries#modal-7 (Bulk remove)', async () => {
      await page.getByRole('button', { name: 'Remove selected' }).click();
    });

    // 7. AuthorizationRequestPopup (Pending request dialog, isolated at end so Escape doesn't re-open on nav)
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await seedPreviewUserSession(page, 'user1', {
      registration: USER1_FICTIONAL_TIN_PROFILE,
      authorizations: [{
        id: 'auth-pending-1',
        payerId: 'user2',
        taxpayerId: 'user1',
        status: 'PENDING',
        requestedAt: Date.now(),
      }],
    });
    await page.goto('/?action=services&lang=en');
    const authModal = page.locator('.taxpay-modal.taxpayer-authorization-modal[role="dialog"]').last();
    await expect(authModal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);
  });
});

test.describe('Rev15 Authenticated States — P2-12 Auth Settings, AuthenticatedDashboardPosition, & Uncovered Auth Tables/Modals', () => {
  test.beforeEach(() => {
    test.skip(
      !process.env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_DISABLED === 'true',
      'Requires mocked Supabase Auth URL env (VITE_SUPABASE_DISABLED=false).',
    );
  });

  test('AuthenticatedDashboardPosition, Auth Profile Settings PUT /auth/v1/user, and modal boundaries', async ({ page }, info) => {
    await mountMockedAuthEnvironment(page);

    await page.goto('/?action=taxpayer_home&lang=en');
    const authDash = page.getByTestId('authenticated-dashboard-v11');
    await expect(authDash).toBeVisible();
    const yearTable = authDash.locator('table.taxpay-unified-table').first();
    await assertFullTableContract(yearTable, 'AuthenticatedDashboardPosition');

    const yearBtn = yearTable.locator('tbody button').nth(1);
    const yearText = (await yearBtn.textContent())?.trim() || '';
    const yrBox = await yearBtn.boundingBox();
    expect(Math.round(yrBox!.height), 'Year table button >= 44px').toBeGreaterThanOrEqual(44);
    await yearBtn.click();
    await expect(yearTable.getByRole('button', { name: yearText })).toHaveAttribute('aria-pressed', 'true');
    await expect(authDash).toContainText(yearText);

    if (info.project.name === 'desktop-1280') {
      await page.getByRole('button', { name: 'Pay tax menu' }).click();
      await page.getByRole('menuitem', { name: 'Pay income tax' }).click();
      const payModal = page.locator('.taxpay-modal[role="dialog"]').last();
      await expect(payModal).toBeVisible();
      await payModal.getByRole('button', { name: /Start new Tax payment/i }).click();
      await expect(payModal.locator('.taxpay-modal__step-count')).toBeVisible();
      await payModal.locator('.taxpay-modal__close').click();
      const draftExitOverlay = page.getByTestId('payment-draft-exit-overlay');
      await expect(draftExitOverlay).toBeVisible();
      for (const btnName of ['Save Draft', 'Keep editing', 'Discard tax payment']) {
        const btn = draftExitOverlay.getByRole('button', { name: btnName });
        await expect(btn).toBeVisible();
        const box = await btn.boundingBox();
        expect(Math.round(box!.height), `${btnName} >= 44px`).toBeGreaterThanOrEqual(44);
      }
      await draftExitOverlay.getByRole('button', { name: 'Keep editing' }).click();
      await expect(draftExitOverlay).toHaveCount(0);
      await expect(payModal).toBeVisible();
      await payModal.locator('.taxpay-modal__close').click();
      await draftExitOverlay.getByRole('button', { name: 'Discard tax payment' }).click();
      await expect(page.locator('.taxpay-modal[role="dialog"]')).toHaveCount(0);
    }

    // P2-12 Authenticated Profile Settings (#taxpay-profile-display-name, #taxpay-profile-language, notification checkbox)
    await page.goto('/?action=account_settings&lang=en');
    await page.locator('#taxpay-profile-display-name').fill('Tariq Verified');
    await page.locator('#taxpay-profile-language').selectOption('bn');
    const notifyCheckbox = page.locator('label.taxpayer-account-toggle input[type="checkbox"]');
    await notifyCheckbox.uncheck();

    const [putReq] = await Promise.all([
      page.waitForRequest((r) => r.url().includes('/auth/v1/user') && r.method() === 'PUT'),
      page.getByRole('button', { name: /Save preferences|পছন্দ সংরক্ষণ/i }).click(),
    ]);
    const sent = putReq.postDataJSON() as { data?: Record<string, unknown> };
    expect(sent.data?.taxpay_display_name).toBe('Tariq Verified');
    expect(sent.data?.taxpay_language).toBe('bn');
    expect(sent.data?.taxpay_in_app_notifications).toBe(false);
    await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang', 'bn');
  });

  test('AccountReviewHistory, AccountBeneficiaryHistory, BeneficiaryProfile (?action=history -> Open beneficiary profile -> Back to activity), CorrectionInquiries, and AccountCenter notification registers', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'Desktop full-cell table contract runs on desktop-1280');
    await mountMockedAuthEnvironment(page);

    await page.goto('/?action=history&lang=en');
    const benHistoryTable = page.getByTestId('beneficiary-payment-history').locator('table.taxpay-unified-table');
    await assertFullTableContract(benHistoryTable, 'AccountBeneficiaryHistory');

    await benHistoryTable.locator('tbody tr').first().click();
    const benReceiptModal = page.locator('.taxpay-modal.receipt-modal[role="dialog"]').last();
    await expect(benReceiptModal).toBeVisible();
    await benReceiptModal.getByRole('button', { name: /Open beneficiary profile/i }).click();
    await expect(page.getByTestId('beneficiary-profile')).toBeVisible();
    await page.getByRole('button', { name: 'Back to activity' }).click();
    await expect(page.getByTestId('beneficiary-payment-history')).toBeVisible();

    const reviewTable = page.getByTestId('account-owner-review-table');
    await assertFullTableContract(reviewTable, 'AccountReviewHistory');
    await reviewTable.locator('tbody tr').first().click();
    await expect(page.locator('.taxpay-modal[role="dialog"]').last()).toBeVisible();
    await page.keyboard.press('Escape');

    await page.goto('/?action=journey&lang=en');
    const journeySection = page.getByTestId('account-sql-tax-journey');
    await expect(journeySection).toBeVisible();
    await journeySection.getByRole('button', { name: 'View payment details' }).first().click();
    await expect(page.locator('.taxpay-modal.receipt-modal[role="dialog"]').last()).toBeVisible();
    await page.keyboard.press('Escape');

    await page.goto('/?action=corrections&lang=en');
    const inquiryTable = page.getByTestId('authenticated-correction-inquiry-table');
    await assertFullTableContract(inquiryTable, 'CorrectionInquiries');
    await inquiryTable.locator('tbody tr').first().click();
    const inquiryModal = page.locator('.taxpay-modal[role="dialog"]').last();
    await expect(inquiryModal).toBeVisible();
    await expect(inquiryModal.getByTestId('correction-history-panel')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.goto('/?action=account_notifications&lang=en');
    await assertFullTableContract(
      page.getByTestId('authenticated-review-notification-register'),
      'AccountCenter Review Notifications',
    );
    await assertFullTableContract(
      page.getByTestId('authenticated-draft-notification-register'),
      'AccountCenter Draft Notifications',
    );
  });
});

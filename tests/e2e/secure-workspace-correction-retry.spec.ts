import { test, expect } from '@playwright/test';
import { setWorkspaceLanguage } from './workspace-language';

const projectRef = 'nbr-taxpay-test';
const syntheticSupabaseUrl = `https://${projectRef}.invalid`;
const userId = '00000000-0000-4000-8000-000000000001';

test('owner can recover a failed private inquiry history load without duplicating a saved inquiry', async ({ page }) => {
  const authUser = {
    id: userId,
    email: 'synthetic-taxpayer@example.invalid',
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00.000Z',
  };
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const accessToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${btoa(JSON.stringify({ sub: userId, aud: 'authenticated', role: 'authenticated', exp: expiresAt }))}.synthetic-signature`;
  let inquiryReads = 0;
  let historyReads = 0;
  let sessionClaimCalls = 0;
  let walkinClaimCalls = 0;
  let allowHistorySuccess = false;
  let failPostSaveRefresh = false;
  let allowPostSaveHistoryRetry = false;
  let postSaveRefreshFailures = 0;
  let postSaveHistorySuccesses = 0;
  let insertCount = 0;
  let submitted = false;
  let insertPayload: unknown = null;
  const inquiry = {
    inquiry_id: 'synthetic-inquiry-1',
    original_reference: 'SYN-REF-123456',
    evidence_state: 'PENDING_EVIDENCE',
    created_at: '2026-01-01T00:00:00.000Z',
    reason: 'Synthetic request for review.',
    requested_outcome: 'Please review this synthetic sample.',
    evidence_note: 'বাংলা supporting evidence for the original payment',
    change_kind: 'ASSESSMENT_YEAR',
    old_value: '2024-25',
    new_value: '2025-26',
    office_review_state: 'MAKER_ACKNOWLEDGED',
    office_review_revision: 2,
    office_review_updated_at: '2026-01-02T00:00:00.000Z',
  };
  const reviewHistory = [
    { inquiry_id: 'synthetic-inquiry-1', event_id: 'synthetic-inquiry-1', event_kind: 'INQUIRY_SUBMITTED', revision: 1, action_code: 'SUBMITTED', actor_role: 'TAXPAYER', source_system: 'TAXPAY_SQL', previous_state: null, next_state: 'PENDING_OFFICER', reason: 'Synthetic request for review.', occurred_at: '2026-01-01T00:00:00.000Z' },
    { inquiry_id: 'synthetic-inquiry-1', event_id: 'synthetic-decision-1', event_kind: 'OFFICE_DECISION', revision: 2, action_code: 'MAKER_ACKNOWLEDGE', actor_role: 'MAKER', source_system: 'OFFICE_SQL', previous_state: 'PENDING_OFFICER', next_state: 'MAKER_ACKNOWLEDGED', reason: 'Synthetic Office decision reason.', occurred_at: '2026-01-02T00:00:00.000Z' },
  ];

  await page.addInitScript(({ storageKey, session }) => {
    localStorage.setItem(storageKey, JSON.stringify(session));
  }, {
    storageKey: `sb-${projectRef}-auth-token`,
    session: {
      access_token: accessToken,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: expiresAt,
      refresh_token: 'synthetic-refresh-token',
      user: authUser,
    },
  });

  await page.route(`${syntheticSupabaseUrl}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body: unknown, status = 200) => route.fulfill({
      status,
      contentType: 'application/json',
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization, apikey, content-type, prefer, x-client-info',
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      },
      body: JSON.stringify(body),
    });

    if (request.method() === 'OPTIONS') return json({}, 200);
    if (url.pathname === '/auth/v1/user' && request.method() === 'GET') return json(authUser);
    if (url.pathname === '/rest/v1/rpc/taxpay_claim_office_initiated_corrections' && request.method() === 'POST') {
      expect(request.postDataJSON()).toEqual({p_limit:20});
      return json(0);
    }
    if (url.pathname === '/rest/v1/rpc/taxpay_claim_story1_session' && request.method() === 'POST') {
      sessionClaimCalls++;
      expect(request.postDataJSON()).toMatchObject({ p_session_id: expect.any(String) });
      return json(1);
    }
    if (url.pathname === '/rest/v1/rpc/taxpay_claim_walkin_payer_payments' && request.method() === 'POST') {
      walkinClaimCalls++;
      expect(request.postDataJSON()).toEqual({});
      return json(0);
    }
    if (url.pathname === '/rest/v1/taxpay_correction_inquiries' && request.method() === 'GET') {
      inquiryReads++;
      if (!allowHistorySuccess) return json({ message: 'Synthetic temporary read failure.' }, 503);
      if (submitted && failPostSaveRefresh && !allowPostSaveHistoryRetry) {
        postSaveRefreshFailures++;
        return json({ message: 'Synthetic post-save refresh failure.' }, 503);
      }
      if (allowPostSaveHistoryRetry) {
        failPostSaveRefresh = false;
        allowPostSaveHistoryRetry = false;
      }
      if (submitted) postSaveHistorySuccesses++;
      expect(url.searchParams.get('requester_uid')).toBe(`eq.${userId}`);
      return json(submitted ? [inquiry] : []);
    }
    if (url.pathname === '/rest/v1/rpc/taxpay_correction_my_history' && request.method() === 'POST') {
      historyReads++;
      expect(request.postDataJSON()).toEqual({ p_limit: 50 });
      return json(submitted ? reviewHistory : []);
    }
    if (url.pathname === '/rest/v1/taxpay_correction_inquiries' && request.method() === 'POST') {
      insertCount++;
      insertPayload = request.postDataJSON();
      expect((insertPayload as Record<string, unknown>).requester_uid).toBe(userId);
      submitted = true;
      // Only the initial submission tests a transient history refresh failure.
      if (insertCount === 1) failPostSaveRefresh = true;
      return json([inquiry]);
    }
    if (request.method() === 'GET') return json([]);
    return json({ message: 'Blocked by the synthetic TaxPay browser test.' }, 403);
  });

  await page.goto('/?action=secure_workspace');
  const inquiryHeading=page.getByRole('heading',{name:'Request a review of an original reference'});
  await expect(inquiryHeading).toHaveClass(/text-taxpay-text/);
  await expect(inquiryHeading).not.toHaveClass(/font-serif-fraunces|text-emerald/);
  await expect(page.getByRole('heading',{name:'My review inquiries'})).toHaveClass(/text-taxpay-text/);
  const history = page.getByRole('region', { name: 'My review inquiries' });
  await expect(page.getByRole('status').filter({ hasText: 'Unable to save or load inquiry' })).toBeVisible();
  const failedReadCount = inquiryReads;
  expect(failedReadCount).toBeGreaterThan(0);
  allowHistorySuccess = true;
  await expect(history.getByRole('button', { name: 'Retry loading inquiries' })).toBeVisible();
  await history.getByRole('button', { name: 'Retry loading inquiries' }).click();
  await expect(history.getByText('No correction inquiries for this account.')).toBeVisible();
  expect(inquiryReads).toBe(failedReadCount + 1);
  await page.waitForLoadState('networkidle');

  await page.getByLabel('Original payment reference (must match your linked payment history)').fill('SYN-REF-123456');
  await page.getByLabel('Reason for requesting a correction review').fill('Synthetic request for review.');
  await page.getByLabel('What outcome are you requesting?').fill('Please review this synthetic sample.');
  await page.getByTestId('correction-supporting-evidence').fill('বাংলা supporting evidence for the original payment');
  await page.getByLabel('Proposed attribution field (optional)').selectOption('ASSESSMENT_YEAR');
  await page.getByLabel('Original value (user supplied)').fill('2024-25');
  await page.getByLabel('Requested value (unverified)').fill('2025-26');
  await page.getByRole('button', { name: 'Save evidence-pending inquiry' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Inquiry saved, but its private history could not be refreshed' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(insertCount).toBe(1);
  expect(sessionClaimCalls).toBe(1);
  expect(walkinClaimCalls).toBe(1);
  expect(postSaveRefreshFailures).toBeGreaterThan(0);
  expect(insertPayload).toMatchObject({
    requester_uid: userId,
    original_reference: 'SYN-REF-123456',
    reason: 'Synthetic request for review.',
    requested_outcome: 'Please review this synthetic sample.',
    evidence_note: 'বাংলা supporting evidence for the original payment',
    change_kind: 'ASSESSMENT_YEAR',
    old_value: '2024-25',
    new_value: '2025-26',
  });
  await expect(page.getByLabel('Original payment reference (must match your linked payment history)')).toHaveValue('');
  await expect(history.getByRole('button', { name: 'Retry loading inquiries' })).toBeVisible();
  expect(inquiryReads).toBeGreaterThan(failedReadCount + 1);
  allowPostSaveHistoryRetry = true;
  await history.getByRole('button', { name: 'Retry loading inquiries' }).click();
  const savedRow=history.locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').filter({hasText:'SYN-REF-123456'});
  await expect(savedRow).toHaveCount(1);
  await expect(savedRow).toContainText('Pending evidence — not an approved correction');
  expect(postSaveHistorySuccesses).toBeGreaterThan(0);
  expect(insertCount).toBe(1);
  await expect(history.getByRole('button', { name: 'Retry loading inquiries' })).toHaveCount(0);
  await savedRow.click();
  const detail=page.getByRole('dialog',{name:'Correction request details'});
  await expect(detail).toBeVisible();
  await expect(detail.getByRole('region',{name:'Reason for correction',exact:true}).getByText('Synthetic request for review.',{exact:true})).toBeVisible();
  await expect(detail.getByTestId('correction-pending-evidence-disclaimer')).toHaveText('Pending evidence — not an approved correction');
  await expect(detail).toContainText(inquiry.inquiry_id);
  await expect(detail).toContainText(inquiry.original_reference);
  await expect(detail.getByText('Requested outcome: Please review this synthetic sample.').filter({visible:true})).toBeVisible();
  const changes=detail.getByRole('region',{name:'Requested changes',exact:true});
  await expect(changes.getByRole('columnheader',{name:'Original value',exact:true})).toBeVisible();
  await expect(changes.getByRole('columnheader',{name:'Requested value',exact:true})).toBeVisible();
  const assessmentChange=changes.getByRole('row').filter({has:changes.getByRole('cell',{name:'Assessment year',exact:true})});
  await expect(assessmentChange).toHaveCount(1);
  await expect(assessmentChange.getByRole('cell')).toHaveText(['Assessment year','2024-2025','2025-2026']);
  const correctionEvents = detail.getByTestId('correction-history-events').getByRole('listitem');
  await expect(correctionEvents).toHaveCount(2);
  await expect(correctionEvents.nth(0)).toContainText('Inquiry submitted');
  await expect(correctionEvents.nth(0)).toContainText('TaxPay SQL');
  await expect(correctionEvents.nth(1)).toContainText('Maker acknowledged');
  await expect(correctionEvents.nth(1)).toContainText('Office Maker');
  await expect(correctionEvents.nth(1)).toContainText('Office SQL');
  await expect(correctionEvents.nth(1)).toContainText('Synthetic Office decision reason.');
  expect(historyReads).toBeGreaterThan(0);

  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);

  // Restore the expanded navigation before exercising its language action at 320px.
  // Preserve the real adaptive scroll behavior; never force-click a hidden control.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.citizen-header')).not.toHaveClass(/citizen-header--hidden/);
  await setWorkspaceLanguage(page, 'bn');
  await expect(page.getByRole('heading',{name:'মূল রেফারেন্স পর্যালোচনার অনুরোধ'})).toHaveClass(/text-taxpay-text/);
  const historyBn = page.getByRole('region', { name: 'আমার পর্যালোচনার অনুসন্ধান' });
  const rowBn=historyBn.locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').filter({hasText:'SYN-REF-123456'});
  await expect(rowBn).toHaveCount(1);
  await rowBn.click();
  const detailBn=page.getByRole('dialog',{name:'সংশোধনের আবেদনের বিবরণ',exact:true});
  const historyPanelBn = detailBn.getByTestId('correction-history-panel');
  await expect(historyPanelBn).toContainText('সংশোধনের ইতিহাস');
  await expect(historyPanelBn.getByTestId('correction-history-events')).toContainText('অফিস মেকার');
  await expect(detailBn.getByRole('region',{name:'সংশোধনের কারণ',exact:true}).getByText('Synthetic request for review.',{exact:true})).toBeVisible();
  await expect(detailBn.getByTestId('correction-pending-evidence-disclaimer')).toHaveText('প্রমাণের অপেক্ষায় — অনুমোদিত সংশোধন নয়');
  await expect(detailBn).toContainText(inquiry.inquiry_id);
  await expect(detailBn).toContainText(inquiry.original_reference);
  await expect(detailBn.getByText('অনুরোধের ফলাফল: Please review this synthetic sample.').filter({visible:true})).toBeVisible();
  const changesBn=detailBn.getByRole('region',{name:'প্রস্তাবিত পরিবর্তন',exact:true});
  await expect(changesBn.getByRole('columnheader',{name:'মূল তথ্য',exact:true})).toBeVisible();
  await expect(changesBn.getByRole('columnheader',{name:'প্রস্তাবিত তথ্য',exact:true})).toBeVisible();
  const assessmentChangeBn=changesBn.getByRole('row').filter({has:changesBn.getByRole('cell',{name:'করবর্ষ',exact:true})});
  await expect(assessmentChangeBn).toHaveCount(1);
  await expect(assessmentChangeBn.getByRole('cell')).toHaveText(['করবর্ষ','2024-2025','2025-2026']);

  const dimensions = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);

  await page.keyboard.press('Escape');
  await expect(detailBn).toHaveCount(0);

  // F-094: Bengali unsolicited payment reporting uses the new stored type.
  await page.getByTestId('correction-case-type').selectOption('UNSOLICITED_PAYMENT_REPORT');
  await page.getByLabel('মূল পরিশোধ রেফারেন্স (আপনার সংযুক্ত পেমেন্ট ইতিহাসের সঙ্গে মিলতে হবে)')
    .fill('SYN-REF-654321');
  await page.getByLabel('কেন এই পরিশোধটি অনাকাঙ্ক্ষিত?')
    .fill('আমি এই পরিশোধের অনুমোদন দিইনি এবং বিষয়টি যাচাই করতে চাই।');
  await page.getByLabel('কী ফলাফল চান?')
    .fill('অফিসের তথ্যগত পর্যালোচনা ও একটি ব্যাখ্যা চাই।');
  await page.getByRole('button',{name:'প্রমাণের অপেক্ষায় থাকা অনুসন্ধান সংরক্ষণ করুন'}).click();
  await expect.poll(()=>insertCount).toBe(2);
  expect(insertPayload).toMatchObject({
    requester_uid:userId,
    original_reference:'SYN-REF-654321',
    case_kind:'UNSOLICITED_PAYMENT_REPORT',
  });
  await expect(page.getByTestId('correction-case-type')).toHaveValue('CORRECTION_REVIEW');
});

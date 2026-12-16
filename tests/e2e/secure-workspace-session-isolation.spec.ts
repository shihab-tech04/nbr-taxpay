import { test, expect } from '@playwright/test';
import { setWorkspaceLanguage } from './workspace-language';

const projectRef = 'nbr-taxpay-test';
const syntheticSupabaseUrl = `https://${projectRef}.invalid`;
const userA = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'synthetic-owner-a@example.invalid',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00.000Z',
};
const userB = {
  ...userA,
  id: '00000000-0000-4000-8000-000000000002',
  email: 'synthetic-owner-b@example.invalid',
};

const makeSession = (user: typeof userA) => {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const accessToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${btoa(JSON.stringify({
    sub: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    exp: expiresAt,
  }))}.synthetic-signature`;
  return {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    refresh_token: `synthetic-refresh-${user.id}`,
    user,
  };
};

const callbackUrl = (session: ReturnType<typeof makeSession>, attempt: number) =>
  `/?action=secure_workspace&synthetic_reauth=${attempt}#access_token=${encodeURIComponent(session.access_token)}&token_type=bearer&expires_in=3600&expires_at=${session.expires_at}&refresh_token=${encodeURIComponent(session.refresh_token)}`;

const drafts = {
  [userA.id]: [{
    id: 'synthetic-draft-a',
    owner_uid: userA.id,
    record_status: 'DRAFT',
    purpose: 'TAX_LIABILITY_PAYMENT',
    category: 'TAX_WITH_RETURN',
    assessment_year: '2026-27',
    amount_minor: 15500,
    memo: 'PRIVATE-OWNER-A-DRAFT',
    created_at: '2026-01-01T00:00:00.000Z',
  }],
  [userB.id]: [{
    id: 'synthetic-draft-b',
    owner_uid: userB.id,
    record_status: 'DRAFT',
    purpose: 'TAX_LIABILITY_PAYMENT',
    category: 'TAX_WITH_RETURN',
    assessment_year: '2026-27',
    amount_minor: 28750,
    memo: 'PRIVATE-OWNER-B-DRAFT',
    created_at: '2026-01-02T00:00:00.000Z',
  }],
};

const inquiries = {
  [userA.id]: [{
    inquiry_id: 'synthetic-inquiry-a',
    original_reference: 'SYN-A-REF-100001',
    evidence_state: 'PENDING_EVIDENCE',
    created_at: '2026-01-01T00:00:00.000Z',
    reason: 'PRIVATE-OWNER-A-INQUIRY',
    requested_outcome: 'Synthetic owner A only.',
    change_kind: null,
    old_value: null,
    new_value: null,
  }],
  [userB.id]: [{
    inquiry_id: 'synthetic-inquiry-b',
    original_reference: 'SYN-B-REF-100002',
    evidence_state: 'PENDING_EVIDENCE',
    created_at: '2026-01-02T00:00:00.000Z',
    reason: 'PRIVATE-OWNER-B-INQUIRY',
    requested_outcome: 'Synthetic owner B only.',
    change_kind: null,
    old_value: null,
    new_value: null,
  }],
};

test('local sign-out clears private UI and re-authentication loads only the new owner in EN/BN', async ({ page }) => {
  const initialSession = makeSession(userA);
  const logoutScopes: string[] = [];
  let failNextLocalLogout = true;

  await page.addInitScript(({ storageKey, session }) => {
    if (window.name === 'taxpay-session-isolation-started') return;
    window.name = 'taxpay-session-isolation-started';
    localStorage.setItem(storageKey, JSON.stringify(session));
  }, {
    storageKey: `sb-${projectRef}-auth-token`,
    session: initialSession,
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
    const ownerFromToken = () => {
      const token = request.headers().authorization?.replace(/^Bearer\s+/i, '').split('.')[1];
      if (!token) return null;
      try { return (JSON.parse(atob(token)) as { sub?: string }).sub ?? null; }
      catch { return null; }
    };

    if (request.method() === 'OPTIONS') return json({});
    if (url.pathname === '/auth/v1/logout') {
      logoutScopes.push(url.searchParams.get('scope') ?? 'global-default');
      if (failNextLocalLogout) {
        failNextLocalLogout = false;
        return json({ message: 'Synthetic sign-out failure.' }, 500);
      }
      return route.fulfill({ status: 204, body: '' });
    }
    if (url.pathname === '/auth/v1/user' && request.method() === 'GET') {
      const ownerId = ownerFromToken();
      const owner = ownerId === userA.id ? userA : ownerId === userB.id ? userB : null;
      return owner ? json(owner) : json({ message: 'Synthetic session is absent.' }, 401);
    }
    if (url.pathname === '/rest/v1/taxpay_payment_drafts' && request.method() === 'GET') {
      const ownerId = url.searchParams.get('owner_uid')?.replace(/^eq\./, '');
      expect(ownerFromToken()).toBe(ownerId);
      return json(ownerId && ownerId in drafts ? drafts[ownerId as keyof typeof drafts] : []);
    }
    if (url.pathname === '/rest/v1/rpc/taxpay_claim_office_initiated_corrections' && request.method() === 'POST') {
      expect([userA.id,userB.id]).toContain(ownerFromToken());
      expect(request.postDataJSON()).toEqual({p_limit:20});
      return json(0);
    }
    if (url.pathname === '/rest/v1/taxpay_correction_inquiries' && request.method() === 'GET') {
      const ownerId = url.searchParams.get('requester_uid')?.replace(/^eq\./, '');
      expect(ownerFromToken()).toBe(ownerId);
      return json(ownerId && ownerId in inquiries ? inquiries[ownerId as keyof typeof inquiries] : []);
    }
    if (request.method() === 'GET') return json([]);
    return json({ message: 'Blocked by the synthetic TaxPay browser test.' }, 403);
  });

  await page.goto('/?action=secure_workspace');
  await expect(page.getByRole('heading', { name: 'Logged-in application user' })).toBeVisible();
  // A real application session must receive account destinations, not the Guest menu.
  const appNavigation = page.locator('.taxpayer-reference-rail .taxpayer-reference-links');
  await expect(appNavigation.getByRole('button',{name:'Activity',includeHidden:true})).toHaveCount(1);
  await expect(appNavigation.getByRole('button',{name:'Tax ledger',includeHidden:true})).toHaveCount(1);
  await expect(appNavigation.getByRole('button',{name:'Payment Status',includeHidden:true})).toHaveCount(0);
  await expect(page.locator('.taxpayer-reference-rail .taxpayer-reference-account')).toHaveCount(0);
  await expect(page.locator('.taxpayer-reference-rail .taxpayer-reference-rail-bottom').getByRole('button',{name:'Profile',exact:true,includeHidden:true})).toHaveCount(1);
  await expect(page.locator('.taxpayer-reference-rail .taxpayer-reference-rail-bottom').getByRole('button',{name:'Profile settings',exact:true,includeHidden:true})).toHaveCount(0);
  await expect(page.getByText('PRIVATE-OWNER-A-DRAFT')).toBeVisible();
  const ownerAHistory = page.getByRole('region', { name: 'My review inquiries' });
  const aRow=ownerAHistory.locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').filter({hasText:'SYN-A-REF-100001'});
  await expect(aRow).toHaveCount(1);
  await expect(aRow).toContainText('Pending evidence — not an approved correction');
  await aRow.click();
  const aDetail=page.getByRole('dialog',{name:'Correction request details',exact:true});
  await expect(aDetail.getByRole('region',{name:'Reason for correction',exact:true}).getByText('PRIVATE-OWNER-A-INQUIRY',{exact:true})).toBeVisible();
  await expect(aDetail.getByTestId('correction-pending-evidence-disclaimer')).toHaveText('Pending evidence — not an approved correction');
  await expect(aDetail).toContainText('SYN-A-REF-100001');
  await expect(aDetail).not.toContainText('PRIVATE-OWNER-B-INQUIRY');
  await page.keyboard.press('Escape');

  await page.locator('#main-content').getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Logged out on this browser. The server could not confirm revoking the session:' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Login with email', exact:true })).toBeVisible();
  await expect(page.getByText(/PRIVATE-OWNER-A-/)).toHaveCount(0);
  await expect(page.getByText('SYN-A-REF-100001')).toHaveCount(0);
  await setWorkspaceLanguage(page, 'bn');
  await expect(page.getByRole('status').filter({ hasText: 'এই ব্রাউজার থেকে লগআউট হয়েছে। সার্ভার সেশন বাতিল নিশ্চিত করতে পারেনি:' })).toBeVisible();
  await setWorkspaceLanguage(page, 'en');
  expect(logoutScopes).toEqual(['local']);

  await page.goto(callbackUrl(makeSession(userA), 1));
  await expect(page.getByRole('heading', { name: 'Logged-in application user' })).toBeVisible();
  await expect(page.getByText('PRIVATE-OWNER-A-DRAFT')).toBeVisible();
  await page.locator('#main-content').getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page.getByText(/PRIVATE-OWNER-A-/)).toHaveCount(0);
  await expect(page.getByText('SYN-A-REF-100001')).toHaveCount(0);
  expect(logoutScopes).toEqual(['local', 'local']);
  expect(await page.evaluate(key => localStorage.getItem(key), `sb-${projectRef}-auth-token`)).toBeNull();

  await page.goto(callbackUrl(makeSession(userB), 2));
  await expect(page.getByRole('heading', { name: 'Logged-in application user' })).toBeVisible();
  await expect(page.getByText('synthetic-owner-b@example.invalid')).toBeVisible();
  await expect(page.getByText('PRIVATE-OWNER-B-DRAFT')).toBeVisible();
  await expect(page.getByText(/PRIVATE-OWNER-A-/)).toHaveCount(0);
  const bRow=page.getByRole('region',{name:'My review inquiries'}).locator('tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible').filter({hasText:'SYN-B-REF-100002'});
  await expect(bRow).toHaveCount(1);
  await expect(bRow).toContainText('Pending evidence — not an approved correction');
  await expect(page.getByText('SYN-A-REF-100001')).toHaveCount(0);

  await setWorkspaceLanguage(page, 'bn');
  await expect(page.getByRole('heading', { name: 'লগইন করা অ্যাপ ব্যবহারকারী' })).toBeVisible();
  await expect(page.getByText('PRIVATE-OWNER-B-DRAFT')).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);
});

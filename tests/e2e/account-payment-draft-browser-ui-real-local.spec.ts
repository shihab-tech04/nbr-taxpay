import { testLoginTin } from '../testLoginTin';
import { enterTaxPayService, openLegacyTaxServiceChoice } from './pay-tax-entry-helper';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { demoLoginOtpCompletedState } from './demo-login-test-state';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chooseBeneficiaryOption } from './beneficiarySearchableSelect';

// Dashboard uses card view with direct Continue/Delete controls on [data-draft-id].
type Account = 'user23' | 'user25' | 'user27' | 'user28' | 'user29' | 'user30';

/** Full React Save Draft → another browser → Continue Draft acceptance.
 * Uses the disposable local Supabase/Edge service, not intercepted REST routes.
 * Never connects to hosted taxpayer data.
 */
test('payment form drafts survive another browser, protect owner isolation and reject stale edits', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const raw = process.env.TAXPAY_LOCAL_SUPABASE_URL;
  const key = process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY;
  if (!raw || !key) throw new Error('Disposable local Supabase is required.');
  const endpoint = new URL(raw);
  if (endpoint.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname)) {
    throw new Error('Refusing hosted SQL draft browser test.');
  }
  const contexts: BrowserContext[] = [];
  const viewport = info.project.name.startsWith('mobile')
    ? { width: 375, height: 812 } : { width: 1280, height: 800 };
  // Independent synthetic owner pairs prevent cross-project drafts from racing.
  // The older serial suite reused user29/user30 in both desktop and mobile.
  const accounts: { owner: Account; other: Account } = info.project.name.startsWith('mobile')
    ? { owner: 'user27', other: 'user28' }
    : { owner: 'user29', other: 'user30' };
  const open = async (id: Account): Promise<Page> => {
    const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', viewport,
      storageState: demoLoginOtpCompletedState });
    contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(9_000);
    page.setDefaultNavigationTimeout(20_000);
    await page.goto('/?action=taxpayer_login');
    await page.locator('#taxpayer-login-user-id').fill(testLoginTin(id));
    await page.getByLabel('Password', { exact: true }).fill(id);
    await page.getByTestId('taxpayer-login-submit').click();
    await expect(page).toHaveURL(/action=taxpayer_home/);
    await page.goto('/?action=guest');
    await expect(page.getByRole('button', { name: 'Save Draft', exact: true })).toBeVisible();
    // The approved form intentionally starts with no payer relationship chosen.
    // Select self before using the receipt-email input; do not bypass this UX gate.
    await page.locator('#guest-payer-self').check();
    await expect(page.locator('#guest-notice-ref')).toHaveCount(0);
    await expect(page.locator('#guest-receipt-email')).toBeVisible();
    return page;
  };
  try {
    const a = await open(accounts.owner);
    const marker = 'CROSS-BROWSER-DRAFT-' + Date.now();
    await a.locator('#guest-receipt-email').fill(marker + '@example.invalid');
    await a.getByRole('button', { name: 'Save Draft', exact: true }).click();
    await expect(a.getByRole('button', { name: 'Draft Saved' })).toBeVisible();
    await expect(a.getByText('Draft saved to your account. You can continue in another browser.')).toHaveCount(0);

    // Dashboard uses the same owner-scoped SQL drafts, not local copies.
    const dashboard = await open(accounts.owner);
    await dashboard.goto('/?action=taxpayer_home');
    const cards = dashboard.getByTestId('dashboard-payment-drafts');
    const firstCard = cards.locator('[data-draft-id]:visible').first();
    await expect(firstCard).toBeVisible();
    const draftId = await firstCard.getAttribute('data-draft-id');
    expect(draftId).toBeTruthy();
    await firstCard.getByRole('button', { name: 'Continue' }).click();
    const restoredModal = dashboard.getByRole('dialog', { name: 'Pay Tax' });
    // The unified account editor revalidates the taxpayer before presenting
    // the restored receipt email in Final Preview, not in the legacy identity step.
    await expect(restoredModal).toHaveClass(/taxpay-v5-locked/);
    await expect(restoredModal.getByTestId('unified-account-own').getByRole('checkbox')).toBeChecked();
    await expect(restoredModal.locator('.taxpay-modal__subtitle')).toHaveText('Logged-in payment');
    await restoredModal.getByRole('button',{name:'Continue to Payment Head'}).click();
    await expect(restoredModal.locator('#guest-assessment-year')).toBeVisible();
    await restoredModal.locator('#guest-tax-amount').fill('125');
    await restoredModal.getByRole('button',{name:'Continue to Final Preview'}).click();
    await expect(restoredModal.getByTestId('restored-payment-contact-email')).toHaveText(marker + '@example.invalid');
    await expect(restoredModal.locator('#guest-receipt-email')).toHaveCount(0);
    await expect(restoredModal.getByTestId('signed-in-facilitator-details').locator('input,button,textarea')).toHaveCount(0);
    await restoredModal.getByRole('button', { name: 'Close payment services' }).click();
    const exitPrompt = restoredModal.getByRole('alertdialog');
    await expect(exitPrompt).toBeVisible();
    // Discard only the unsaved preview edits, keeping the existing SQL draft
    // and revision unchanged for the independent stale-write checks below.
    await exitPrompt.getByTestId('payment-draft-exit-discard-row').getByRole('button').click();
    await expect(restoredModal).toHaveCount(0);
    await expect(cards.locator('[data-draft-id="' + draftId + '"]:visible')).toBeVisible();

    // The existing draft makes Pay Tax open its compact two-choice modal.
    // Regression: choosing Start new must EXPAND to the original complete payer
    // selection, never leave the second card clipped behind the footer.
    const entry = await open(accounts.owner);
    await entry.goto('/?action=landing');
    await openLegacyTaxServiceChoice(entry);
    const entryModal = entry.getByRole('dialog', { name: 'Pay Tax' });
    const draftGate = entryModal.getByTestId('account-draft-entry');
    await expect(draftGate.getByRole('button', { name: 'Start new Tax payment' })).toBeVisible();
    const compactHeight = await entryModal.evaluate(node => node.getBoundingClientRect().height);
    await draftGate.getByRole('button', { name: 'Continue from draft' }).click();
    await expect(draftGate.getByTestId('saved-payment-draft-list').locator('[data-draft-id]').first()).toBeVisible();
    await entryModal.locator('.taxpay-modal__header .taxpay-modal__back').click();
    await expect(draftGate.getByRole('button', { name: 'Start new Tax payment' })).toBeVisible();
    await draftGate.getByRole('button', { name: 'Start new Tax payment' }).click();
    await expect(entryModal.locator('[data-payer-relationship]')).toHaveCount(2);
    await expect(entryModal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Continue' })).toBeVisible();

    // Start new is itself reached from the saved-draft choice modal.
    // Its Back action belongs in the existing header and must return to that
    // choice, NOT close Pay Tax or add another bottom/body action.
    const newPaymentBack = entryModal.locator('.taxpay-modal__header .taxpay-modal__back');
    await expect(newPaymentBack).toBeVisible();
    await expect(newPaymentBack).toHaveAttribute('aria-label', 'Back');
    await expect(entryModal.locator('.taxpay-modal__header .taxpay-modal__close')).toBeVisible();
    await expect(entryModal.locator('.taxpay-modal__body button[aria-label="Back"]')).toHaveCount(0);
    const headerSpacing = await entryModal.locator('.taxpay-modal__header').evaluate(header => {
      const back = header.querySelector<HTMLElement>('.taxpay-modal__back')!.getBoundingClientRect();
      const title = header.querySelector<HTMLElement>('.taxpay-modal__title')!.getBoundingClientRect();
      const close = header.querySelector<HTMLElement>('.taxpay-modal__close')!.getBoundingClientRect();
      return { beforeTitle: title.left - back.right, beforeClose: close.left - title.right };
    });
    expect(headerSpacing.beforeTitle).toBeGreaterThanOrEqual(7);
    expect(headerSpacing.beforeClose).toBeGreaterThanOrEqual(7);

    await newPaymentBack.click();
    await expect(draftGate.getByRole('button', { name: 'Continue from draft' })).toBeVisible();
    await expect(draftGate.getByRole('button', { name: 'Start new Tax payment' })).toBeVisible();
    await expect(entryModal.locator('.taxpay-modal__footer')).toHaveCount(0);
    await expect(newPaymentBack).toHaveCount(0);
    await draftGate.getByRole('button', { name: 'Start new Tax payment' }).click();
    await expect(newPaymentBack).toBeVisible();
    await expect(entryModal.locator('[data-payer-relationship]')).toHaveCount(2);
    await expect(entryModal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Continue' })).toBeVisible();

    const measure = () => entryModal.evaluate(modal => {
      const cards = Array.from(modal.querySelectorAll<HTMLElement>('[data-payer-relationship]'));
      const body = modal.querySelector<HTMLElement>('.taxpay-modal__body');
      const footer = modal.querySelector<HTMLElement>('.taxpay-modal__footer');
      return {
        height: modal.getBoundingClientRect().height,
        cardCount: cards.length,
        finalCardBottom: cards.at(-1)?.getBoundingClientRect().bottom ?? Number.POSITIVE_INFINITY,
        bodyBottom: body?.getBoundingClientRect().bottom ?? 0,
        footerTop: footer?.getBoundingClientRect().top ?? 0,
        bodyScrollHeight: body?.scrollHeight ?? Number.POSITIVE_INFINITY,
        bodyClientHeight: body?.clientHeight ?? 0,
      };
    });
    await expect.poll(async () => {
      const m = await measure();
      return m.cardCount === 2 && m.finalCardBottom <= m.bodyBottom - 1 &&
        m.finalCardBottom <= m.footerTop - 1 && m.bodyScrollHeight <= m.bodyClientHeight + 2 &&
        (info.project.name.startsWith('mobile') ? m.height >= compactHeight - 1 : m.height >= compactHeight + 35);
    }, { timeout: 10_000, message: 'Start new must expand the modal and reveal both payer cards above its footer' }).toBe(true);
    console.log('DRAFT_TO_ORIGINAL_MODAL_GEOMETRY', JSON.stringify({ project: info.project.name, compactHeight, expanded: await measure() }));
    await entry.screenshot({ path: 'test-results/draft-to-original-payer-' + info.project.name + '.png' });
    // A second Back must survive after entering and leaving Taxpayer details.
    // This is the exact real-world regression: the payer screen previously
    // lost its Back arrow after a payment started.
    await entryModal.locator('[data-payer-relationship="SELF"]').click();
    await entryModal.locator('[data-payment-entry="OTHER_TAX"]').click();
    await entryModal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Continue' }).click();
    await expect(entryModal.locator('.taxpay-modal__title')).toHaveText('Taxpayer details');
    const payerBack = entryModal.locator('.taxpay-modal__header .taxpay-modal__back');
    await expect(payerBack).toBeVisible();
    await payerBack.click();
    await expect(entryModal.locator('.taxpay-modal__title')).toHaveText('Pay Tax');
    await expect(entryModal.locator('[data-payer-relationship]')).toHaveCount(2);
    await expect(entryModal.locator('[data-payer-relationship="SELF"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(entryModal.locator('[data-payment-entry="OTHER_TAX"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(entryModal.locator('.taxpay-modal__footer').getByRole('button', { name: 'Continue' })).toBeVisible();
    await expect(payerBack, 'Back must survive after returning from Taxpayer details').toBeVisible();
    await payerBack.click();
    await expect(draftGate.getByRole('button', { name: 'Start new Tax payment' })).toBeVisible();
    await expect(draftGate.getByRole('button', { name: 'Continue from draft' })).toBeVisible();
    await expect(entryModal.locator('.taxpay-modal__footer')).toHaveCount(0);
    await expect(payerBack).toHaveCount(0);
    await draftGate.getByRole('button', { name: 'Start new Tax payment' }).click();
    await expect(payerBack).toBeVisible();
    await expect(entryModal.locator('[data-payer-relationship]')).toHaveCount(2);
    await entryModal.getByRole('button', { name: 'Close payment services' }).click();

    const b = await open(accounts.owner);
    await b.locator('.payment-form-draft-controls__open').click();
    await expect(b.getByRole('button', { name: 'Continue', exact: true }).first()).toBeVisible();
    await b.getByRole('button', { name: 'Continue', exact: true }).first().click();
    await expect(b.locator('#guest-receipt-email')).toHaveValue(marker + '@example.invalid');
    await b.locator('#guest-receipt-email').fill(marker + '-UPDATED@example.invalid');
    await b.getByRole('button', { name: 'Save Draft', exact: true }).click();
    await expect(b.getByRole('button', { name: 'Draft Saved' })).toBeVisible();
    await expect(b.getByText('Draft saved to your account. You can continue in another browser.')).toHaveCount(0);

    // Browser A is still at the older revision; no silent loss of Browser B's changes.
    await a.locator('#guest-receipt-email').fill(marker + '-STALE@example.invalid');
    await a.getByRole('button', { name: 'Save Draft', exact: true }).click();
    await expect(a.getByRole('alert').filter({ hasText: /changed in another session/ })).toBeVisible();
    // F-079: the newer saved revision stays intact, and the payer can
    // explicitly open that version instead of overwriting it from stale form data.
    await expect(a.getByRole('button', { name: 'Save my edits as a new draft' })).toBeVisible();
    await a.getByRole('button', { name: 'Open latest saved version' }).click();
    await expect(a.locator('#guest-receipt-email')).toHaveValue(marker + '-UPDATED@example.invalid');
    await expect(a.getByRole('button', { name: 'Save my edits as a new draft' })).toHaveCount(0);

    const unrelated = await open(accounts.other);
    await unrelated.locator('.payment-form-draft-controls__open').click();
    await expect(unrelated.getByText('Payment draft', { exact: true })).toHaveCount(0);
    await expect(unrelated.locator('#guest-receipt-email')).not.toHaveValue(marker + '-UPDATED@example.invalid');

    // Separate owner: dashboard Delete is a two-action confirmation and persists.
    await unrelated.locator('#guest-receipt-email').fill('DASHBOARD-DELETE-' + Date.now() + '@example.invalid');
    await unrelated.getByRole('button', { name: 'Save Draft' }).click();
    await expect(unrelated.getByRole('button', { name: 'Draft Saved' })).toBeVisible();
    await unrelated.goto('/?action=taxpayer_home');
    const otherCards = unrelated.getByTestId('dashboard-payment-drafts');
    const otherCard = otherCards.locator('[data-draft-id]:visible').first();
    await expect(otherCard).toBeVisible();
    await otherCard.getByRole('button', { name: 'Delete' }).click();
    await expect(otherCard.getByRole('button', { name: 'Confirm delete' })).toBeVisible();
    await otherCard.getByRole('button', { name: 'Cancel' }).click();
    await expect(otherCard).toBeVisible();
    await otherCard.getByRole('button', { name: 'Delete' }).click();
    await otherCard.getByRole('button', { name: 'Confirm delete' }).click();
    await expect(otherCard).toHaveCount(0);


    await b.locator('.payment-form-draft-controls__open').click();
    await b.getByRole('button', { name: 'Delete', exact: true }).first().click();
    await b.getByRole('button', { name: 'Confirm delete', exact: true }).click();
    await expect(b.getByText('Draft deleted.')).toBeVisible();

    // A fresh same-account browser does not recover a deleted draft.
    const fresh = await open(accounts.owner);
    await fresh.locator('.payment-form-draft-controls__open').click();
    await expect(fresh.getByText('Payment draft', { exact: true })).toHaveCount(0);
    await dashboard.goto('/?action=taxpayer_home');
    await expect(dashboard.getByTestId('dashboard-payment-drafts')
      .locator('[data-draft-id="' + draftId + '"]:visible')).toHaveCount(0);
  } finally {
    await Promise.allSettled(contexts.map(context => context.close()));
  }
});

test('payment form drafts survive another browser and retain multiline challan remarks', async ({ browser }, info) => {
  test.setTimeout(90_000);
  const raw = process.env.TAXPAY_LOCAL_SUPABASE_URL;
  if (!raw) throw new Error('Disposable local Supabase is required.');
  const endpoint = new URL(raw);
  if (endpoint.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname))
    throw new Error('Refusing hosted SQL draft browser test.');
  const owner: Account = info.project.name.startsWith('mobile') ? 'user23' : 'user25';
  const contextOptions = {
    baseURL: 'http://127.0.0.1:4173',
    viewport: info.project.name.startsWith('mobile') ? { width: 375, height: 812 } : { width: 1280, height: 800 },
    storageState: demoLoginOtpCompletedState,
  };
  const contexts: BrowserContext[] = [];
  const openAccount = async () => {
    const context = await browser.newContext(contextOptions);
    contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    await page.goto('/?action=taxpayer_login');
    await page.locator('#taxpayer-login-user-id').fill(testLoginTin(owner));
    await page.getByLabel('Password', { exact: true }).fill(owner);
    await page.getByTestId('taxpayer-login-submit').click();
    await expect(page).toHaveURL(/action=taxpayer_home/);
    return { context, page };
  };
  try {
    const { page: first } = await openAccount();
    await first.goto('/?action=landing');
    const firstDialog = await openLegacyTaxServiceChoice(first);
    await enterTaxPayService(firstDialog, 'OTHER_TAX_PAYMENT', 'SELF');
    await firstDialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
    const batch = firstDialog.getByTestId('other-tax-batch');
    await batch.locator('[data-head-group="Advance Tax"] summary').click();
    await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
    await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('35');
    const remarks = 'বাংলা চালান মন্তব্য: অতিরিক্ত করের তথ্য\nEnglish challan note preserved across draft resume.';
    await firstDialog.locator('#guest-payment-remarks').fill(remarks);
    await firstDialog.getByRole('button', { name: 'Save Draft', exact: true }).click();
    await expect(firstDialog.getByRole('button', { name: 'Draft Saved' })).toBeVisible();

    const { page: second } = await openAccount();
    await second.goto('/?action=landing');
    const secondDialog = await openLegacyTaxServiceChoice(second);
    const draftEntry = secondDialog.getByTestId('account-draft-entry');
    await expect(draftEntry.getByRole('button', { name: 'Continue from draft' })).toBeVisible();
    await draftEntry.getByRole('button', { name: 'Continue from draft' }).click();
    const savedList = draftEntry.getByTestId('saved-payment-draft-list');
    const savedDraft = savedList.locator('[data-draft-id]').first();
    await expect(savedDraft).toBeVisible();
    const savedDraftId = await savedDraft.getAttribute('data-draft-id');
    expect(savedDraftId).toBeTruthy();
    await savedDraft.click();
    await expect(secondDialog.locator('#guest-payment-remarks')).toHaveValue(remarks);

    // Remove the isolated synthetic fixture through the account dashboard's
    // confirmed delete action after verifying the resumed form.
    await second.goto('/?action=taxpayer_home');
    const dashboardDraft = second.getByTestId('dashboard-payment-drafts')
      .locator('[data-draft-id="' + savedDraftId + '"]:visible');
    await expect(dashboardDraft).toBeVisible();
    await dashboardDraft.getByRole('button', { name: 'Delete' }).click();
    await expect(dashboardDraft.getByRole('button', { name: 'Confirm delete' })).toBeVisible();
    await dashboardDraft.getByRole('button', { name: 'Confirm delete' }).click();
    await expect(dashboardDraft).toHaveCount(0);
  } finally {
    await Promise.allSettled(contexts.map(context => context.close()));
  }
});

test('user1 Overview shows account-scoped saved drafts with Continue and confirmed Delete', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const raw = process.env.TAXPAY_LOCAL_SUPABASE_URL;
  const key = process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY;
  if (!raw || !key) throw new Error('Disposable local Supabase is required.');
  const endpoint = new URL(raw);
  if (endpoint.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname)) {
    throw new Error('Refusing hosted SQL draft browser test.');
  }
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:4173',
    viewport: info.project.name.startsWith('mobile') ? { width: 375, height: 812 } : { width: 1280, height: 800 },
    storageState: demoLoginOtpCompletedState,
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    await page.goto('/?action=taxpayer_login');
    await page.locator('#taxpayer-login-user-id').fill(testLoginTin('user1'));
    await page.getByLabel('Password', { exact: true }).fill('user1');
    await page.getByTestId('taxpayer-login-submit').click();
    await expect(page).toHaveURL(/action=taxpayer_home/);
    await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible();

    // Create an actual owner-scoped local SQL draft, not a fixture card.
    await page.goto('/?action=guest');
    await page.locator('#guest-payer-self').check();
    const marker = 'USER1-OVERVIEW-DRAFT-' + Date.now();
    await page.locator('#guest-receipt-email').fill(marker + '@example.invalid');
    await page.getByRole('button', { name: 'Save Draft', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Draft Saved' })).toBeVisible();

    await page.goto('/?action=taxpayer_home');
    const workspace = page.getByTestId('user1-synthetic-workspace');
    await workspace.locator('.taxpay-bento-tasks__tabs').getByRole('button',{name:/Drafts/}).click();
    const cards = workspace.getByTestId('dashboard-payment-drafts');
    // Follow-ups is tabbed in the approved overview; expose the saved-draft panel before its actions.
    await workspace.getByRole('button', { name: /^Drafts/ }).click();
    await expect(cards.getByRole('heading', { name: 'Saved payment drafts' })).toBeVisible();
    const savedCard = cards.locator('[data-draft-id]:visible').first();
    await expect(savedCard).toBeVisible();
    const id = await savedCard.getAttribute('data-draft-id');
    expect(id).toBeTruthy();
    // The entire approved Overview and its existing Pay action must remain mounted
    // and keep their geometry when a payment dialog covers the page.
    const idsBefore = await cards.locator('[data-draft-id]:visible').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-draft-id')).sort());
    const countBefore = idsBefore.length;
    const layoutBefore = await cards.boundingBox();
    expect(layoutBefore).not.toBeNull();
    const desktopPay = page.locator('.taxpayer-reference-main-action');
    if (page.viewportSize()!.width > 900) await expect(desktopPay).toBeVisible();
    // Preserve existing user1 financial dashboard; insert cards after the heading.
    await expect(workspace.getByRole('heading', { name: 'Payments at a glance' })).toBeVisible();
    await savedCard.getByRole('button', { name: 'Continue' }).click();
    const payment = page.getByRole('dialog', { name: 'Pay Tax' });
    await expect(payment).toHaveClass(/taxpay-v5-locked/);
    await expect(payment.getByTestId('unified-account-own').getByRole('checkbox')).toBeChecked();
    await expect(payment.locator('.taxpay-modal__subtitle')).toHaveText('Logged-in payment');
    await payment.getByRole('button',{name:'Continue to Payment Head'}).click();
    await expect(payment.locator('#guest-assessment-year')).toBeVisible();
    await payment.locator('#guest-tax-amount').fill('125');
    await payment.getByRole('button',{name:'Continue to Final Preview'}).click();
    await expect(payment.getByTestId('restored-payment-contact-email')).toHaveText(marker + '@example.invalid');
    await expect(payment.locator('#guest-receipt-email')).toHaveCount(0);
    await expect(payment.getByTestId('signed-in-facilitator-details').locator('input,button,textarea')).toHaveCount(0);
    await expect(cards).toBeVisible();
    await expect(cards.locator('[data-draft-id]:visible')).toHaveCount(countBefore);
    if (page.viewportSize()!.width > 900) await expect(desktopPay).toBeVisible();
    const layoutUnderModal = await cards.boundingBox();
    expect(layoutUnderModal).not.toBeNull();
    // Opening a modal intentionally scroll-locks the page and can change viewport Y.
    // Compare the card's dimensions, not its scroll-relative screen coordinate.
    expect(Math.abs(layoutUnderModal!.width - layoutBefore!.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(layoutUnderModal!.height - layoutBefore!.height)).toBeLessThanOrEqual(2);
    // The underlying Overview remains visually mounted, but an open modal
    // intentionally removes it from the accessibility tree and keyboard flow.
    const summaryUnderModal = workspace.getByRole('heading', { name: 'Payments at a glance', includeHidden: true });
    await expect(summaryUnderModal).toBeVisible();
    await expect(workspace.getByRole('heading', { name: 'Payments at a glance' })).toHaveCount(0);
    expect(await workspace.evaluate(el => Boolean(el.closest('[inert][aria-hidden="true"]')))).toBe(true);
    await payment.getByRole('button', { name: 'Close payment services' }).click();
    // A resumed, draft-eligible payment must not be silently dismissed.
    const exitPrompt = payment.getByRole('alertdialog');
    await expect(exitPrompt).toBeVisible();
    const saveExit = exitPrompt.getByRole('button', { name: 'Save Draft', exact: true });
    await expect(saveExit).toBeEnabled();
    await saveExit.click();
    // Observe the actual persistence result, not just modal geometry. Surface
    // a rejected write/readback immediately; do not retry a financial draft
    // mutation or dismiss the editor in the test to manufacture success.
    await expect.poll(async () => {
      const failure = await exitPrompt.getByRole('alert').allTextContents();
      if (failure.length) return 'save rejected: ' + failure.join(' ');
      if (await payment.count() === 0) return 'closed after confirmed save';
      return 'still saving';
    }, { message: 'Owner-scoped draft update and SQL readback must complete before closing', timeout: 15_000 }).toBe('closed after confirmed save');
    await expect(payment).toHaveCount(0);
    await expect(workspace.getByRole('heading', { name: 'Payments at a glance' })).toBeVisible();
    await expect(cards.locator('[data-draft-id]:visible')).toHaveCount(countBefore);

    // Preserve the sidebar and saved draft cards. The approved four-slot
    // mobile dock replaces the retired floating Pay button and is suppressed
    // during a payment modal; it must recover after closing the modal.
    const mobilePay = page.locator('[data-mobile-dock-pay="true"]');
    const activePayment = page.getByRole('dialog', {name:'Pay Tax'});
    const checkRecoveredDock = async () => {
      await expect(activePayment).toHaveCount(0);
      await page.evaluate(() => window.scrollTo(0,0));
      await expect(mobilePay).toBeVisible();
      await expect(mobilePay).toBeEnabled();
      const dock = page.getByRole('navigation',{name:'Mobile primary navigation'});
      await expect(dock.locator('.citizen-bottom-nav__item')).toHaveCount(4);
      await expect(dock.getByRole('button',{name:'Home',exact:true})).toBeVisible();
      await expect(dock.getByRole('button',{name:'Beneficiaries',exact:true})).toBeVisible();
      await expect(dock.getByRole('button',{name:'Activity',exact:true})).toBeVisible();
      await expect(mobilePay).toBeVisible();
    };
    if (page.viewportSize()!.width > 900) {
      await desktopPay.click();
      await page.locator('.taxpayer-reference-rail').getByRole('menuitem',{name:'Pay income tax',exact:true}).click();
      await expect(page.getByRole('dialog', { name: 'Pay Tax' })
        .getByRole('button', { name: 'Continue from draft' })).toBeVisible();
      await expect(desktopPay).toBeVisible();
      await expect(cards.locator('[data-draft-id]:visible')).toHaveCount(countBefore);
      await page.setViewportSize({ width: 375, height: 812 });
      await expect(mobilePay).toHaveCount(0);
      await expect(cards.locator('[data-draft-id]:visible')).toHaveCount(countBefore);
      await page.getByRole('dialog', { name: 'Pay Tax' })
        .getByRole('button', { name: 'Close payment services' }).click();
      await checkRecoveredDock();
    } else {
      await checkRecoveredDock();
      await mobilePay.click();
      await page.getByRole('menuitem',{name:'Pay income tax',exact:true}).click();
      await expect(page.getByRole('dialog', { name: 'Pay Tax' })
        .getByRole('button', { name: 'Continue from draft' })).toBeVisible();
      await expect(mobilePay).toHaveCount(0);
      await expect(cards.locator('[data-draft-id]:visible')).toHaveCount(countBefore);
      await page.getByRole('dialog', { name: 'Pay Tax' })
        .getByRole('button', { name: 'Close payment services' }).click();
      await checkRecoveredDock();
    }
    const matching = workspace.getByTestId('dashboard-payment-drafts').locator('[data-draft-id="' + id + '"]:visible');
    await expect(matching).toBeVisible();
    await matching.getByRole('button', { name: 'Delete' }).click();
    await expect(matching.getByRole('button', { name: 'Confirm delete' })).toBeVisible();
    await matching.getByRole('button', { name: 'Cancel' }).click();
    await expect(matching).toBeVisible();
    await matching.getByRole('button', { name: 'Delete' }).click();
    await matching.getByRole('button', { name: 'Confirm delete' }).click();
    await expect(matching).toHaveCount(0);
    // Other user1 saved drafts must not be deleted or changed by this action.
    await page.reload();
    await workspace.locator('.taxpay-bento-tasks__tabs').getByRole('button',{name:/Drafts/}).click();
    await expect(workspace.getByTestId('dashboard-payment-drafts').locator('[data-draft-id="' + id + '"]:visible')).toHaveCount(0);
    // Reload starts on Requests; open Drafts to verify the empty-state recovery action.
    await workspace.getByRole('button', { name: /^Drafts/ }).click();
    const empty = workspace.getByTestId('dashboard-payment-drafts');
    await expect(empty).toBeVisible();
    const retained = idsBefore.filter(candidate => candidate !== id);
    await expect.poll(() => empty.locator('[data-draft-id]:visible').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('data-draft-id')).sort())).toEqual(retained);
    // This shared User1 fixture can carry drafts from earlier mandatory
    // journeys. Deleting this draft must retain every sibling. Exercise the
    // empty-state CTA only when the account actually has no remaining drafts.
    if (retained.length === 0) {
      await expect(empty.getByTestId('dashboard-drafts-empty')).toBeVisible();
      await expect(empty.getByRole('button',{name:'Start a payment'})).toBeVisible();
      await empty.getByRole('button',{name:'Start a payment'}).click();
      await expect(page.getByRole('dialog',{name:'Pay Tax'})).toBeVisible();
    } else {
      await expect(empty.getByTestId('dashboard-drafts-empty')).toHaveCount(0);
    }

  } finally {
    await context.close();
  }
});

for (const language of ['en', 'bn'] as const) {
  test(`payment form drafts survive another browser with real Auth ownership, recovery and isolation (${language})`, async ({ browser }, info) => {
    test.setTimeout(120_000);
    const raw = process.env.TAXPAY_LOCAL_SUPABASE_URL;
    const key = process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY;
    const dsn = process.env.TAXPAY_LOCAL_PG_DSN;
    if (!raw || !key || !dsn) throw new Error('Disposable local Supabase is required.');
    const endpoint = new URL(raw);
    const database = new URL(dsn);
    if (endpoint.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname) ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname)) {
      throw new Error('Refusing hosted or non-loopback Auth/draft/payment test targets.');
    }
    const bn = language === 'bn';
    const viewport = info.project.name.startsWith('mobile')
      ? { width: 375, height: 812 } : { width: 1280, height: 800 };
    const contexts: BrowserContext[] = [];
    const query = (sql: string) => {
      const result = spawnSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
        encoding: 'utf8', timeout: 10_000,
        env: {
          ...process.env,
          PGHOST: database.hostname,
          PGPORT: database.port || '5432',
          PGUSER: decodeURIComponent(database.username),
          PGPASSWORD: decodeURIComponent(database.password),
          PGDATABASE: database.pathname.slice(1),
        },
      });
      if (result.status !== 0) throw new Error('Disposable SQL read failed: ' + result.stderr.slice(0, 500));
      return result.stdout.trim();
    };
    const createOwner = async (label: string) => {
      const email = `${label}-${randomUUID()}@example.invalid`;
      const password = randomBytes(32).toString('base64url');
      const response = await fetch(new URL('/auth/v1/signup', endpoint.origin), {
        method: 'POST', headers: { apikey: key, 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      expect(response.status).toBe(200);
      const body = await response.json() as {
        user?: { id?: string };
        session?: { access_token?: string; refresh_token?: string; expires_at?: number };
        access_token?: string; refresh_token?: string; expires_at?: number;
      };
      const session = body.session ?? body;
      expect(body.user?.id).toBeTruthy();
      expect(session.access_token).toBeTruthy();
      expect(session.refresh_token).toBeTruthy();
      return {
        id: body.user!.id!,
        session: session as { access_token: string; refresh_token: string; expires_at?: number },
      };
    };
    const owner = await createOwner('account-draft-owner');
    const other = await createOwner('account-draft-other');
    const paymentCountBefore = query('select count(*) from public.sim_payment_transactions');
    const appUrl = (action: string, session: { access_token: string; refresh_token: string; expires_at?: number }) =>
      `/?action=${action}&lang=${language}#access_token=${encodeURIComponent(session.access_token)}` +
      `&refresh_token=${encodeURIComponent(session.refresh_token)}&token_type=bearer&expires_in=3600&expires_at=` +
      (session.expires_at ?? Math.floor(Date.now() / 1000) + 3600);
    const open = async (session: { access_token: string; refresh_token: string; expires_at?: number }, action: string) => {
      const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', viewport });
      contexts.push(context);
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      await page.goto(appUrl(action, session));
      await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang', language);
      return page;
    };
    const readRows = async (session: { access_token: string }, filters: Record<string, string>) => {
      const url = new URL('/rest/v1/taxpay_account_payment_form_drafts', endpoint.origin);
      url.searchParams.set('select', 'id,owner_uid,service,form_payload,revision,created_at,updated_at');
      for (const [name, value] of Object.entries(filters)) url.searchParams.set(name, value);
      const response = await fetch(url, { headers: { apikey: key, Authorization: 'Bearer ' + session.access_token } });
      expect(response.status).toBe(200);
      return await response.json() as Array<{
        id: string; owner_uid: string; service: string; form_payload: Record<string, unknown>; revision: number;
      }>;
    };
    const readBeneficiaries = async (session: { access_token: string }) => {
      const url = new URL('/rest/v1/taxpay_beneficiaries', endpoint.origin);
      url.searchParams.set('select', 'owner_uid,tin,display_name,tag,relationship');
      const response = await fetch(url, { headers: { apikey: key, Authorization: 'Bearer ' + session.access_token } });
      expect(response.status).toBe(200);
      return await response.json() as Array<{
        owner_uid: string; tin: string; display_name: string; tag: string; relationship: string | null;
      }>;
    };
    try {
    const beneficiarySetup = await open(owner.session, 'beneficiaries');
    await expect(beneficiarySetup.getByTestId('beneficiaries-page')).toBeVisible();
    await beneficiarySetup.getByRole('button', { name: bn ? 'তালিকা তৈরি' : 'Create list', exact: true }).first().click();
    const listDialog = beneficiarySetup.getByRole('dialog', { name: bn ? 'তালিকা তৈরি' : 'Create list' });
    await listDialog.locator('#beneficiary-create-list-name').fill('Draft beneficiaries');
    await listDialog.getByRole('button', { name: bn ? 'তালিকা তৈরি' : 'Create list', exact: true }).click();
    await beneficiarySetup.getByRole('button', { name: bn ? 'উপকারভোগী যোগ' : 'Add beneficiary', exact: true }).click();
    const beneficiaryDialog = beneficiarySetup.getByRole('dialog', { name: bn ? 'উপকারভোগী যোগ' : 'Beneficiary entry' });
    await beneficiaryDialog.locator('#beneficiary-tin').fill('012345678901');
    await beneficiaryDialog.locator('#beneficiary-name').fill('Local Draft Beneficiary');
    await chooseBeneficiaryOption(beneficiaryDialog, 'beneficiary-tag', 'clients');
    await beneficiaryDialog.getByRole('button', { name: bn ? 'উপকারভোগী যোগ' : 'Add beneficiary', exact: true }).click();
    await expect(beneficiarySetup.getByText(bn ? 'উপকারভোগী সংরক্ষিত হয়েছে।' : 'Beneficiary saved.')).toBeVisible();
    const ownerBeneficiaries = await readBeneficiaries(owner.session);
    expect(ownerBeneficiaries).toHaveLength(1);
    expect(ownerBeneficiaries[0]).toMatchObject({
      owner_uid: owner.id, tin: '012345678901', display_name: 'Local Draft Beneficiary', tag: 'clients', relationship: null,
    });
    expect(await readBeneficiaries(other.session)).toEqual([]);

    const payer = await open(owner.session, 'history');
    // A route reached through a real local Auth callback enables the existing
    // signed-in draft actor; no preview identity or mocked transport is used.
    await payer.goto(`/?action=guest&lang=${language}&initialCategory=ADVANCE_TAX`);
    const saveLabel = bn ? 'খসড়া সংরক্ষণ করুন' : 'Save Draft';
    const savedLabel = bn ? 'খসড়া সংরক্ষিত' : 'Draft Saved';
    const continueLabel = bn ? 'চালিয়ে যান' : 'Continue';
    const marker = `AUTH-DRAFT-${language}-${randomUUID()}`;
    const receiptPhone = '01712345678';
    const receiptEmail = `draft-${language}-${randomUUID()}@example.invalid`;
    await payer.locator('#guest-payer-other').check();
    const beneficiaryPicker = payer.getByTestId('saved-beneficiary-picker');
    await expect(beneficiaryPicker).toContainText('Local Draft Beneficiary');
    await beneficiaryPicker.locator('input[type="radio"]').check();
    await expect(payer.locator('#guest-notice-ref')).toHaveCount(0);
    await expect(payer.locator('#guest-phone')).toBeVisible();
    await expect(payer.locator('#guest-receipt-email')).toBeVisible();
    await payer.locator('#guest-phone').fill(receiptPhone);
    await payer.locator('#guest-receipt-email').fill(receiptEmail);
    await payer.getByRole('button', { name: bn ? 'পেমেন্ট খাতে এগিয়ে যান' : 'Continue to Payment Head', exact: true }).click();
    await payer.locator('#guest-income-type-NON_COMPANY').check();
    const availableHead = payer.locator('input[name="guest-payment-head"]:not(:disabled)').first();
    await expect(availableHead).toBeVisible();
    const selectedHeadId = Number(await availableHead.getAttribute('value'));
    expect(Number.isSafeInteger(selectedHeadId)).toBe(true);
    await availableHead.check();
    await payer.locator('#guest-assessment-year').selectOption('2025-26');
    await payer.locator('#guest-tax-amount').fill('125.75');
    await payer.locator('#guest-payment-remarks').fill(marker);
    await payer.getByRole('button', { name: saveLabel, exact: true }).click();
    await expect(payer.getByRole('button', { name: savedLabel, exact: true })).toBeVisible();

    const firstRows = await readRows(owner.session, { owner_uid: 'eq.' + owner.id });
    expect(firstRows).toHaveLength(1);
    const draftId = firstRows[0].id;
    expect(firstRows[0]).toMatchObject({ owner_uid: owner.id, revision: 1 });
    expect(firstRows[0].form_payload).toMatchObject({
      category: 'ADVANCE_TAX', step: 2, paymentRemarks: marker, forSelf: false, tin: '012345678901',
      otherTaxpayerName: 'Local Draft Beneficiary', phone: receiptPhone, receiptEmail,
      incomeTaxType: 'NON_COMPANY', assessmentYear: '2025-26', selectedHeadIds: [selectedHeadId],
      amountInputs: { [selectedHeadId]: '125.75' },
    });

    // A separate fresh form creates a sibling draft for the same owner. The
    // later discard must remove only the selected draft, never this sibling.
    const sibling = await open(owner.session, 'guest');
    const siblingMarker = marker + '-SIBLING@example.invalid';
    await sibling.locator('#guest-payer-self').check();
    await expect(sibling.locator('#guest-notice-ref')).toHaveCount(0);
    await sibling.locator('#guest-receipt-email').fill(siblingMarker);
    await sibling.getByRole('button', { name: saveLabel, exact: true }).click();
    await expect(sibling.getByRole('button', { name: savedLabel, exact: true })).toBeVisible();
    const siblingRows = await readRows(owner.session, { owner_uid: 'eq.' + owner.id });
    expect(siblingRows).toHaveLength(2);
    const siblingDraft = siblingRows.find(row => row.form_payload.receiptEmail === siblingMarker);
    expect(siblingDraft).toMatchObject({ owner_uid: owner.id, revision: 1 });
    expect(siblingDraft?.id).not.toBe(draftId);

    // A second browser reloads the owner dashboard from Auth-backed SQL.
    const resume = await open(owner.session, 'taxpayer_home');
    const cards = resume.getByTestId('dashboard-payment-drafts');
    const card = cards.locator('[data-draft-id="' + draftId + '"]:visible');
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: continueLabel, exact: true }).click();
    const modal = resume.getByRole('dialog', { name: bn ? 'কর পরিশোধ' : 'Pay Tax' });
    await expect(modal.locator('#guest-assessment-year')).toHaveValue('2025-26');
    await expect(modal.locator('#guest-income-type-NON_COMPANY')).toBeChecked();
    await expect(modal.locator('#guest-head-' + selectedHeadId)).toBeChecked();
    await expect(modal.locator('#guest-tax-amount')).toHaveValue('125.75');
    await expect(modal.locator('#guest-payment-remarks')).toHaveValue(marker);

    // The approved embedded Pay Tax modal retains the payer relationship from the
    // draft entry. Its relationship selector is not duplicated inside this step.
    const modalBack = modal.locator('.taxpay-modal__back');
    await expect(modalBack).toHaveAttribute('aria-label', bn ? 'ফিরুন' : 'Back');
    await modalBack.click();
    await expect(modal.locator('[data-payer-relationship]')).toHaveCount(0);
    await expect(modal.locator('.taxpay-modal__subtitle')).toContainText(
      bn ? 'অন্য করদাতার কর পরিশোধে সহায়তা করুন' : 'Facilitate another taxpayer’s payment');
    await expect(modal.locator('#guest-notice-ref')).toHaveCount(0);
    await expect(modal.locator('#guest-phone')).toHaveValue(receiptPhone);
    await expect(modal.locator('#guest-receipt-email')).toHaveValue(receiptEmail);
    const restoredPicker = modal.getByTestId('saved-beneficiary-picker');
    await expect(restoredPicker).toContainText('Local Draft Beneficiary');
    await expect(restoredPicker.locator('input[name="payment-beneficiary"]')).toBeChecked();
    await modal.locator('.taxpay-modal__footer-actions')
      .getByRole('button', { name: bn ? 'খাত ও পরিমাণে এগিয়ে যান' : 'Continue to purpose & amount', exact: true }).click();

    await expect(modal.locator('#guest-assessment-year')).toHaveValue('2025-26');
    await expect(modal.locator('#guest-income-type-NON_COMPANY')).toBeChecked();
    await expect(modal.locator('#guest-head-' + selectedHeadId)).toBeChecked();
    await expect(modal.locator('#guest-tax-amount')).toHaveValue('125.75');
    await modal.locator('#guest-tax-amount').fill('126.75');
    await modal.getByRole('button', { name: saveLabel, exact: true }).click();
    await expect(modal.getByRole('button', { name: savedLabel, exact: true })).toBeVisible();

    const updatedRows = await readRows(owner.session, { owner_uid: 'eq.' + owner.id, id: 'eq.' + draftId });
    expect(updatedRows).toHaveLength(1);
    expect(updatedRows[0]).toMatchObject({ id: draftId, owner_uid: owner.id, revision: 2 });
    expect(updatedRows[0].form_payload).toMatchObject({
      category: 'ADVANCE_TAX', step: 2, paymentRemarks: marker, forSelf: false, tin: '012345678901',
      otherTaxpayerName: 'Local Draft Beneficiary', phone: receiptPhone, receiptEmail,
      incomeTaxType: 'NON_COMPANY', assessmentYear: '2025-26', selectedHeadIds: [selectedHeadId],
      amountInputs: { [selectedHeadId]: '126.75' },
    });

    // The first browser retains revision 1; a stale update must be rejected.
    await payer.getByRole('button', { name: bn ? 'পূর্ববর্তী ধাপ' : 'Back', exact: true }).click();
    await expect(payer.locator('#guest-notice-ref')).toHaveCount(0);
    await expect(payer.locator('#guest-receipt-email')).toHaveValue(receiptEmail);
    await payer.getByRole('button', { name: bn ? 'পেমেন্ট খাতে এগিয়ে যান' : 'Continue to Payment Head', exact: true }).click();
    await payer.locator('#guest-payment-remarks').fill(marker + '-STALE');
    await payer.getByRole('button', { name: saveLabel, exact: true }).click();
    await expect(payer.getByRole('alert').filter({ hasText: /changed in another session/ })).toBeVisible();
    const afterConflict = await readRows(owner.session, { owner_uid: 'eq.' + owner.id, id: 'eq.' + draftId });
    expect(afterConflict[0]?.form_payload.amountInputs).toEqual({ [selectedHeadId]: '126.75' });

    // F-079: preserve browser A's edits as a SEPARATE revision-1 draft.
    // Browser B's newer revision-2 original must remain exactly as stored.
    await expect(payer.locator('#guest-payment-remarks')).toHaveValue(marker + '-STALE');
    const forkLabel = bn ? 'আমার পরিবর্তন নতুন খসড়ায় রাখুন' : 'Save my edits as a new draft';
    await payer.getByRole('button', { name: forkLabel, exact: true }).click();
    await expect(payer.getByRole('button', { name: savedLabel, exact: true })).toBeVisible();
    const allAfterFork = await readRows(owner.session, { owner_uid: 'eq.' + owner.id });
    const fork = allAfterFork.find(row => row.id !== draftId && row.id !== siblingDraft!.id);
    expect(fork).toMatchObject({ owner_uid: owner.id, revision: 1 });
    expect(fork?.form_payload.paymentRemarks).toBe(marker + '-STALE');
    expect(allAfterFork.find(row => row.id === draftId)?.form_payload.amountInputs)
      .toEqual({ [selectedHeadId]: '126.75' });

    // Refresh then resume the exact updated value. Draft activity must not create a payment.
    await resume.goto(`/?action=taxpayer_home&lang=${language}`);
    await expect(cards.locator('[data-draft-id="' + draftId + '"]:visible')).toBeVisible();
    await cards.locator('[data-draft-id="' + draftId + '"]:visible').getByRole('button', { name: continueLabel, exact: true }).click();
    const refreshedModal = resume.getByRole('dialog', { name: bn ? 'কর পরিশোধ' : 'Pay Tax' });
    await expect(refreshedModal.locator('#guest-assessment-year')).toHaveValue('2025-26');
    await expect(refreshedModal.locator('#guest-income-type-NON_COMPANY')).toBeChecked();
    await expect(refreshedModal.locator('#guest-head-' + selectedHeadId)).toBeChecked();
    await expect(refreshedModal.locator('#guest-tax-amount')).toHaveValue('126.75');
    await refreshedModal.locator('.taxpay-modal__header .taxpay-modal__close').click();
    const exitPrompt = refreshedModal.getByRole('alertdialog');
    await expect.poll(async () => await refreshedModal.count() === 0 || await exitPrompt.count() > 0).toBe(true);
    if (await refreshedModal.count() > 0) {
      await exitPrompt.getByRole('button', { name: saveLabel, exact: true }).click();
    }
    await expect(refreshedModal).toHaveCount(0);

    // Another real Auth user cannot see the row in UI or PostgREST.
    const stranger = await open(other.session, 'taxpayer_home');
    const strangerCards = stranger.getByTestId('dashboard-payment-drafts');
    await expect(strangerCards.getByTestId('dashboard-drafts-empty')).toBeVisible();
    await expect(stranger.getByText(marker, { exact: false })).toHaveCount(0);
    expect(await readRows(other.session, { owner_uid: 'eq.' + other.id, id: 'eq.' + draftId })).toEqual([]);
    expect(await readBeneficiaries(other.session)).toEqual([]);

    // Delete confirmation can be cancelled; confirming deletes this draft only.
    const finalCard = cards.locator('[data-draft-id="' + draftId + '"]:visible');
    await finalCard.getByRole('button', { name: bn ? /^মুছুন:/ : /^Delete:/ }).click();
    await expect(finalCard.getByRole('button', { name: bn ? 'মুছে ফেলা নিশ্চিত করুন' : 'Confirm delete', exact: true })).toBeVisible();
    await finalCard.getByRole('button', { name: bn ? 'বাতিল' : 'Cancel', exact: true }).click();
    await expect(finalCard).toBeVisible();
    await finalCard.getByRole('button', { name: bn ? /^মুছুন:/ : /^Delete:/ }).click();
    await finalCard.getByRole('button', { name: bn ? 'মুছে ফেলা নিশ্চিত করুন' : 'Confirm delete', exact: true }).click();
    await expect(finalCard).toHaveCount(0);
    expect(await readRows(owner.session, { owner_uid: 'eq.' + owner.id, id: 'eq.' + draftId })).toEqual([]);
    const siblingCard = cards.locator('[data-draft-id="' + siblingDraft!.id + '"]:visible');
    await expect(siblingCard).toBeVisible();
    const remainingRows = await readRows(owner.session, { owner_uid: 'eq.' + owner.id });
    expect(remainingRows).toHaveLength(2);
    expect(remainingRows.find(row => row.id === siblingDraft!.id))
      .toMatchObject({ id: siblingDraft!.id, owner_uid: owner.id, revision: 1 });
    expect(remainingRows.find(row => row.id === fork!.id)?.form_payload.paymentRemarks)
      .toBe(marker + '-STALE');
    const forkCard = cards.locator('[data-draft-id="' + fork!.id + '"]:visible');
    await expect(forkCard).toBeVisible();
    await forkCard.getByRole('button', { name: bn ? /^মুছুন:/ : /^Delete:/ }).click();
    await forkCard.getByRole('button', { name: bn ? 'মুছে ফেলা নিশ্চিত করুন' : 'Confirm delete', exact: true }).click();
    await expect(forkCard).toHaveCount(0);
    expect((await readRows(owner.session, { owner_uid: 'eq.' + owner.id })).map(row => row.id))
      .toEqual([siblingDraft!.id]);
    await siblingCard.getByRole('button', { name: bn ? /^মুছুন:/ : /^Delete:/ }).click();
    await siblingCard.getByRole('button', { name: bn ? 'মুছে ফেলা নিশ্চিত করুন' : 'Confirm delete', exact: true }).click();
    await expect(siblingCard).toHaveCount(0);
    expect(await readRows(owner.session, { owner_uid: 'eq.' + owner.id })).toEqual([]);
    await expect(cards.getByTestId('dashboard-drafts-empty')).toBeVisible();
    await cards.getByRole('button', { name: bn ? 'পেমেন্ট শুরু করুন' : 'Start a payment' }).click();
    await expect(cards.page().getByRole('dialog', { name: bn ? 'কর পরিশোধ' : 'Pay Tax' })).toBeVisible();
    expect(query('select count(*) from public.sim_payment_transactions')).toBe(paymentCountBefore);
    } finally {
      await Promise.allSettled(contexts.map(context => context.close()));
    }
  });
}

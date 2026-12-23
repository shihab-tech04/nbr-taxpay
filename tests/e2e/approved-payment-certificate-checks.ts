import { expect, type Locator } from '@playwright/test';

/** Ordinary recorded payment certificate (not the separate zero-tax Gift sample
 * or the unavailable/read-only state). The approved document omits the legacy
 * disclosure/status footer. A certificate is a record locator, not settlement. */
export async function expectApprovedPaymentCertificate(document: Locator) {
  await expect(document).toBeVisible();
  await expect(document.getByTestId('universal-certificate-header')).toBeVisible();
  await expect(document.getByTestId('payment-certificate-total')).not.toBeEmpty();
  await expect(document.getByTestId('certificate-record-type')).toHaveCount(0);
  await expect(document.getByTestId('universal-certificate-footer')).toHaveCount(0);
  await expect(document).not.toContainText(/BB-SCRL|TREASURY_SCROLLED|PAID & SCROLLED/);
  const live = document.getByTestId('certificate-verification');
  const local = document.getByTestId('certificate-local-preview');
  await expect(live.or(local)).toHaveCount(1);
  if (await live.count()) {
    await expect(document.getByTestId('payment-certificate-reference')).toContainText('SK-PC-');
    const href = await live.getByTestId('certificate-verification-link').getAttribute('href');
    expect(href).toBeTruthy();
    const url = new URL(href!);
    expect(url.searchParams.get('action')).toBe('payment_details');
    const transactionId = url.searchParams.get('transactionId');
    expect(transactionId).toMatch(/^[0-9a-f-]{36}$/i);
    await expect(document.getByTestId('payment-certificate-reference')).toContainText('SK-PC-' + transactionId);
    expect([...url.searchParams.keys()].sort()).toEqual(['action', 'transactionId']);
    await expect(live.locator('img')).toHaveAttribute('src', /^data:image\/gif;base64,/);
    await expect(live.locator('.payment-certificate-document__verification-note')).toContainText(/authorized account|অনুমোদিত অ্যাকাউন্ট/);
  } else {
    await expect(document.getByTestId('payment-certificate-reference')).toContainText('SAMPLE-PC-');
    await expect(local.getByTestId('certificate-verification-link')).toHaveCount(0);
    await expect(local.locator('img')).toHaveCount(0);
    await expect(local.locator('.payment-certificate-document__verification-note')).toContainText(/no server verification|সার্ভারে যাচাইযোগ্য নয়/);
  }
}

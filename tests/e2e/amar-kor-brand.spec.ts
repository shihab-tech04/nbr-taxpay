import { expect, test } from '@playwright/test';
import { setWorkspaceLanguage } from './workspace-language';
import {openPublicInformationFromDefaultHome} from './public-default-shell';

const approvedLogoAlt='সহজকর — আমার করেই গড়ব স্বদেশ';

test('approved Sohojkor branding stays consistent across public and taxpayer shells', async ({ page }) => {
  await openPublicInformationFromDefaultHome(page);
  await expect(page).toHaveTitle(/সহজকর \| Sohojkor/);
  const headerLogo = page.getByTestId('home2-sohojkor-logo');
  const footerLogo = page.getByTestId('home2-footer-sohojkor-logo');
  await expect(headerLogo).toHaveAttribute('alt', approvedLogoAlt);
  await expect.poll(() => headerLogo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(footerLogo).toHaveAttribute('alt', approvedLogoAlt);
  await expect.poll(() => footerLogo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

  await setWorkspaceLanguage(page, 'bn');
  await expect(headerLogo).toHaveAttribute('alt', approvedLogoAlt);
  await expect(footerLogo).toHaveAttribute('alt', approvedLogoAlt);

  await page.goto('/?action=taxpayer_login&lang=bn');
  const bengaliDialog = page.getByRole('dialog', { name: 'আপনার সহজকর অ্যাকাউন্টে লগইন করুন' });
  await expect(bengaliDialog).toBeVisible();
  await bengaliDialog.getByRole('button', { name: 'বন্ধ করুন' }).click();
  const home2 = page.getByTestId('home2-root');
  await expect(home2).toBeVisible();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(home2).toHaveAttribute('lang', 'bn');
  await expect(home2.getByTestId('home2-nbr-logo')).toBeVisible();
  const home2Logo=home2.getByTestId('home2-sohojkor-logo');
  await expect.poll(()=>home2Logo.evaluate((image: HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(0);
  await expect.poll(async()=>home2.getByTestId('home2-footer-sohojkor-logo').getAttribute('src')).toBe(await home2Logo.getAttribute('src'));
  await setWorkspaceLanguage(page, 'en');
  await expect(home2).toHaveAttribute('lang', 'en');
  await expect(home2Logo).toBeVisible();
  await page.goto('/?action=taxpayer_login&lang=en');
  await expect(page.getByRole('dialog', { name: 'Log In to your Shohojkor Account' })).toBeVisible();
});

test('last published Sohojkor logo remains approved across desktop and mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPublicInformationFromDefaultHome(page);
  const logo = page.getByTestId('home2-sohojkor-logo');
  await expect(logo).toHaveAttribute('src', /\/branding\/published\/sohojkor-logo-v18\.jpg/);
  await expect(logo).toHaveCSS('width', '128px');
  await expect(logo).toHaveCSS('height', '48px');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(logo).toHaveCSS('width', '90px');
  await expect(logo).toHaveCSS('height', '36px');
});

test('flat wordmark footer stays readable without horizontal overflow', async ({ page }) => {
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    await openPublicInformationFromDefaultHome(page,'bn');
    const footer = page.getByRole('contentinfo');
    await expect(footer.getByTestId('home2-footer-sohojkor-logo')).toBeVisible();
    await expect(footer.getByRole('navigation',{name:'Footer'}).getByRole('button',{name:'পেমেন্টের অবস্থা ও তথ্য'})).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test('public footer is a single compact bar on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPublicInformationFromDefaultHome(page);
  const footer = page.getByRole('contentinfo');
  await expect(footer).toBeVisible();
  const height = await footer.evaluate(element => element.getBoundingClientRect().height);
  expect(height).toBeLessThan(160);
  const links = footer.getByRole('navigation', { name: 'Footer' });
  for (const duplicatedLabel of ['Home', 'User guide']) {
    await expect(links.getByRole('button', { name: duplicatedLabel, exact: true })).toHaveCount(0);
  }
  for (const utilityLabel of ['Payment status & details', 'Payment records & corrections', 'Security & support', 'Report']) {
    await expect(links.getByRole('button', { name: utilityLabel, exact: true })).toBeVisible();
  }
  await expect(links.getByRole('link', { name: 'NBR publications' })).toBeVisible();
});

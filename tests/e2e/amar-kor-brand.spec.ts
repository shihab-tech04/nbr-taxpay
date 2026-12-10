import { expect, test } from '@playwright/test';
import { setWorkspaceLanguage } from './workspace-language';
import {openPublicInformationFromDefaultHome} from './public-default-shell';

const approvedLogoAlt='সহজকর — আমার করেই গড়ব স্বদেশ';

test('approved Sohojkor branding stays consistent across public and taxpayer shells', async ({ page }) => {
  await openPublicInformationFromDefaultHome(page);
  await expect(page).toHaveTitle(/সহজকর \| Sohojkor/);
  await expect(page.locator('.public-home-wordmark')).toHaveAttribute('alt', approvedLogoAlt);
  await expect.poll(() => page.locator('.public-home-wordmark').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.public-home-brand__copy small')).toHaveCount(0);
  await expect(page.locator('.public-footer__wordmark')).toHaveAttribute('alt', approvedLogoAlt);
  await expect.poll(() => page.locator('.public-footer__wordmark').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

  await setWorkspaceLanguage(page, 'bn');
  await expect(page.locator('.public-home-wordmark')).toHaveAttribute('alt', approvedLogoAlt);
  await expect(page.locator('.public-home-brand__copy small')).toHaveCount(0);
  await expect(page.locator('.public-footer__wordmark')).toHaveAttribute('alt', approvedLogoAlt);

  await page.goto('/?action=office_login&lang=bn');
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
  await page.goto('/?action=office_login&lang=en');
  await expect(page.getByRole('dialog', { name: 'Login to your sohojkor account' })).toBeVisible();
});

test('last published Sohojkor logo remains approved across desktop and mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPublicInformationFromDefaultHome(page);
  const logo = page.locator('.public-home-wordmark');
  await expect(logo).toHaveAttribute('src', /\/branding\/published\/sohojkor-logo-v18\.jpg/);
  await expect(logo).toHaveCSS('width', '123px');
  await expect(logo).toHaveCSS('height', '42px');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(logo).toHaveCSS('width', '98px');
  await expect(logo).toHaveCSS('height', '34px');
});

test('flat wordmark footer stays readable without horizontal overflow', async ({ page }) => {
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    await openPublicInformationFromDefaultHome(page,'bn');
    const footer = page.getByRole('contentinfo', { name: 'সহজকর ফুটার' });
    await expect(footer.locator('.public-footer__wordmark')).toBeVisible();
    if(width<=900) {
      await page.evaluate(() => window.scrollTo(0,document.documentElement.scrollHeight));
      await footer.locator('.public-footer__mobile-more > summary').click();
      await expect(footer.getByRole('navigation',{name:'ফুটারের আরও লিংক'}).getByRole('button',{name:'পেমেন্টের অবস্থা ও তথ্য'})).toBeVisible();
    } else {
      await expect(footer.getByRole('navigation',{name:'ফুটার নেভিগেশন'}).getByRole('button',{name:'পেমেন্টের অবস্থা ও তথ্য'})).toBeVisible();
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test('public footer is a single compact row on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPublicInformationFromDefaultHome(page);
  const footer = page.getByRole('contentinfo', { name: 'Sohojkor footer' });
  const positions = await footer.locator('.public-footer__identity, .public-footer__navs, .public-footer__bottom').evaluateAll(
    elements => elements.map(element => element.getBoundingClientRect().top)
  );
  expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(20);
  const height = await footer.evaluate(element => element.getBoundingClientRect().height);
  expect(height).toBeLessThan(95);
  const links = footer.getByRole('navigation', { name: 'Footer navigation' });
  for (const duplicatedLabel of ['Home', 'User guide']) {
    await expect(links.getByRole('button', { name: duplicatedLabel, exact: true })).toHaveCount(0);
  }
  for (const utilityLabel of ['Payment status & details', 'Payment records & corrections', 'Security & support', 'Report']) {
    await expect(links.getByRole('button', { name: utilityLabel, exact: true })).toBeVisible();
  }
  await expect(links.getByRole('link', { name: 'NBR publications' })).toBeVisible();
});

import { chromium, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
const base = 'https://shihab-tech04.github.io/nbr-taxpay/';
const expected = '49acd8baa1090aef03cd2a8ffda8c8701f6addfc432053401e381ebffc98e7c0';
const results = [];
await mkdir('test-results/ws01-hosted', {recursive:true});
const browser = await chromium.launch({headless:true});
try {
 for (const width of [320,375,1280]) for (const lang of ['en','bn']) {
  const page = await browser.newPage({viewport:{width,height:900},isMobile:width<960,hasTouch:width<960});
  try {
   await page.goto(base+'?lang='+lang,{waitUntil:'domcontentloaded',timeout:45000});
   const root=page.getByTestId('home2-root'), header=root.getByRole('banner'), brand=header.getByTestId('home2-header-brand');
   await expect(root).toBeVisible({timeout:30000});
   await expect(root.getByTestId('home2-reference')).toBeVisible();
   await expect(root.getByTestId('home2-guide-action')).toBeVisible();
   const footer=root.getByRole('contentinfo');
   await expect(footer).toBeVisible();
   await expect(footer.locator('a[href*="action=landing"], a[href*="action=home-3"]')).toHaveCount(0);
   await expect(footer.getByRole('link',{name:/^(Original Home|মূল পাতা|Home 3)$/})).toHaveCount(0);
   await expect(brand.getByRole('img')).toHaveCount(2);
   const nbr=brand.getByTestId('home2-nbr-logo'), divider=brand.getByTestId('home2-brand-divider'), logo=brand.getByTestId('home2-sohojkor-logo');
   await expect(nbr).toBeVisible(); await expect(divider).toBeVisible(); await expect(logo).toBeVisible();
   await expect.poll(()=>nbr.evaluate(el=>el.naturalWidth)).toBe(793);
   await expect.poll(()=>nbr.evaluate(el=>el.naturalHeight)).toBe(157);
   await expect.poll(()=>logo.evaluate(el=>el.naturalWidth)).toBeGreaterThan(0);
   const src=await nbr.evaluate(el=>el.currentSrc);
   const bytes=await page.request.get(src);
   expect(bytes.ok()).toBe(true); expect(createHash('sha256').update(await bytes.body()).digest('hex')).toBe(expected);
   const n=await nbr.boundingBox(), d=await divider.boundingBox(), s=await logo.boundingBox(), h=await header.boundingBox();
   expect(n.x+n.width).toBeLessThan(d.x);expect(d.x+d.width).toBeLessThan(s.x);expect(s.x+s.width).toBeLessThanOrEqual(h.x+h.width);expect(d.width).toBeLessThanOrEqual(2);
   expect(Math.abs(n.width/n.height-793/157)).toBeLessThan(0.2);
   await expect(header.getByRole('navigation')).toHaveCount(0);await expect(header.getByRole('button')).toHaveCount(2);
   await expect(header.getByRole('button',{name:lang==='en'?'Login':'লগইন',exact:true})).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
   expect(await header.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
   const logoSrc=await logo.evaluate(el=>el.currentSrc);
   expect(logoSrc).not.toBe(src);
   await page.screenshot({path:'test-results/ws01-hosted/'+width+'-'+lang+'.png',animations:'disabled',fullPage:true});
   await header.getByRole('button',{name:lang==='en'?'Switch to Bangla':'Switch to English'}).click();
   await expect(header.getByRole('button',{name:lang==='en'?'Switch to English':'Switch to Bangla'})).toBeVisible();
   await expect(brand.getByTestId('home2-nbr-logo')).toBeVisible();
   await page.goto(base+'?lang='+lang,{waitUntil:'domcontentloaded'});
   await page.getByTestId('home2-pay').click();
   await expect(page.getByRole('dialog',{name:/Pay Tax|কর পরিশোধ/})).toBeVisible();
   await page.goto(base+'?action=landing&lang='+lang,{waitUntil:'domcontentloaded'});
   await expect(page.getByTestId('home2-root')).toHaveCount(0);
   await expect(page.locator('.public-benefits__item')).toHaveCount(6);
   await page.goto(base+'?action=home-3&lang='+lang,{waitUntil:'domcontentloaded'});
   await expect(page.getByTestId('home2-root')).toHaveCount(0);
   results.push({width,lang,assetSha256:expected,logoSrc,status:'PASS'});
   console.log('PASS hosted WS01 '+width+' '+lang);
  } finally {await page.close();}
 }
 await writeFile('test-results/ws01-hosted/results.json',JSON.stringify({base,mainSha:'f8ef2eb804f77ec96d886f3fa85dceeb5fa338bd',results},null,2));
} finally {await browser.close();}

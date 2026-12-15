import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

/**
 * User screenshot regression — 23 Nov 2026, homepage only.
 * Real rendered public Home and shared nav/search/footer geometry.
 * No hosted writes, payment submissions, or synthetic probe elements.
 */
test('Home search, benefit padding and footer remain aligned at real viewport sizes in EN/BN', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'One exhaustive layout audit across viewports');
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const viewports = [
    { width: 320, height: 720 },
    { width: 375, height: 812 },
    { width: 768, height: 900 },
    { width: 1024, height: 900 },
    { width: 1186, height: 1254 },
    { width: 1280, height: 864 },
    { width: 1440, height: 900 },
    { width: 1769, height: 864 },
    { width: 1920, height: 1080 },
  ];
  for (const viewport of viewports) {
    for (const lang of ['en', 'bn'] as const) {
      await page.setViewportSize(viewport);
      await page.goto('/?action=landing&lang=' + lang);
      await expect(page.getByTestId('home2-reference')).toBeVisible();
      await expect(page.locator('[data-benefit]')).toHaveCount(7);
      await page.evaluate(async () => { await document.fonts.ready; });
      const geometry = await page.evaluate(() => {
        const rectOf = (el: Element | null, label: string) => {
          if (!el) throw new Error('Missing public-home element ' + label);
          const b = el.getBoundingClientRect();
          return { x:b.x, y:b.y, left:b.left, right:b.right, top:b.top, bottom:b.bottom, width:b.width, height:b.height };
        };
        const overlap = (a:{left:number,right:number,top:number,bottom:number}, b:{left:number,right:number,top:number,bottom:number}) =>
          a.left < b.right - 1 && a.right > b.left + 1 &&
          a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const root = document.querySelector('[data-testid="home2-root"]')!;
        const searchHeading = root.querySelector('[data-testid="home2-record-heading"]')!;
        const searchCard = searchHeading.parentElement!;
        const inputEl = root.querySelector<HTMLInputElement>('[data-testid="home2-reference"]')!;
        const fieldEl = inputEl.parentElement!;
        const buttonEl = fieldEl.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        const firstBenefit = root.querySelector<HTMLElement>('[data-benefit="payments"]')!;
        const footerEl = root.querySelector<HTMLElement>('footer[role="contentinfo"]')!;
        const helpEl = root.querySelector<HTMLElement>('[data-testid="home2-help-trigger"]');
        const nav = Array.from(footerEl.querySelectorAll('nav button'))
          .filter(el => getComputedStyle(el).display !== 'none')
          .map(el => {
            const b = el.getBoundingClientRect();
            return { left:b.left, right:b.right, top:b.top, bottom:b.bottom };
          });
        const help = helpEl ? rectOf(helpEl, 'help-trigger') : null;
        const footerCollision = nav.some((a, i) => nav.some((b, j) => i < j && overlap(a, b)));
        return {
          record: rectOf(searchCard, 'search-card'),
          firstBenefit: rectOf(firstBenefit, 'payments-benefit'),
          footer: rectOf(footerEl, 'footer'),
          nav,
          help,
          footerCollision,
          footerHelpCollision: help ? nav.some(part => overlap(part, help)) : false,
          field: rectOf(fieldEl, 'search-field'),
          input: rectOf(inputEl, 'search-input'),
          button: rectOf(buttonEl, 'search-submit'),
          horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
          inputSize: parseFloat(getComputedStyle(inputEl).fontSize),
        };
      });
      expect(geometry.horizontalOverflow, JSON.stringify({viewport,lang,geometry})).toBeLessThanOrEqual(2);
      expect(geometry.inputSize).toBeGreaterThanOrEqual(14);
      expect(geometry.button.width).toBeGreaterThanOrEqual(40);
      expect(geometry.button.height).toBeGreaterThanOrEqual(40);
      expect(geometry.button.right).toBeLessThanOrEqual(geometry.field.right + 1);
      expect(geometry.button.left).toBeGreaterThan(geometry.field.left);
      if (viewport.width >= 960) {
        expect(geometry.field.height, JSON.stringify({viewport,lang,geometry})).toBeLessThanOrEqual(56);
        expect(geometry.field.height).toBeGreaterThanOrEqual(48);
        expect(geometry.nav.length).toBe(5);
        expect(geometry.footerCollision, JSON.stringify({viewport,lang,geometry})).toBe(false);
        expect(geometry.footerHelpCollision, JSON.stringify({viewport,lang,geometry})).toBe(false);
      }
      if (viewport.width <= 375) {
        await expect(page.getByTestId('home2-root').getByRole('navigation')).toBeVisible();
      }
      if ((viewport.width === 1769 || viewport.width === 375) && lang === 'en') {
        await mkdir('test-results', {recursive:true});
        await page.screenshot({path:`test-results/home-layout-${viewport.width}-${lang}.png`, fullPage:true});
      }
    }
  }
});

import { expect, test } from '@playwright/test';
import { mockPublishedBannerCms } from './mock-published-banners';
import { mockActivitySql } from './mock-activity-sql';

test.beforeEach(async ({ page }) => {
  await mockPublishedBannerCms(page);
});

/** WCAG 2.1 relative luminance and contrast ratio calculator for rgb/rgba strings. */
function contrastRatio(fgRgb: string, bgRgb: string): number {
  const parse = (value: string): [number, number, number] => {
    const m = value.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
    if (!m) throw new Error('Unparseable color: ' + value);
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  };
  const lum = ([r, g, b]: [number, number, number]) => {
    const channel = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const l1 = lum(parse(fgRgb));
  const l2 = lum(parse(bgRgb));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('M01 + M02 + M03: Phase 01 typography, palette/nav contrast, and unified 3-group table system in EN and BN', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs full responsive width sweep across EN/BN in one pass');
  test.setTimeout(180000);

  await mockActivitySql(page);

  for (const lang of ['en', 'bn'] as const) {
    // 1. Check signed-in History (6-column universal table with multiple status states)
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/?action=history&demoUser=user1&qaScenario=1&scenarioYear=2025-2026&lang=' + lang);
    const historyTable = page.getByTestId('taxpayer-transaction-table');
    await expect(historyTable).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    // M01: Loaded font family, 16px base, 400 body, 600 header, >=14px readable secondary/badge text, tabular-nums
    const m01 = await page.evaluate((expectedLang) => {
      const shell = document.querySelector<HTMLElement>('.taxpay-citizen-shell');
      const table = document.querySelector<HTMLElement>('[data-testid="taxpayer-transaction-table"]');
      const th = table?.querySelector<HTMLElement>('thead th');
      const td = table?.querySelector<HTMLElement>('tbody td');
      const amountCell = table?.querySelector<HTMLElement>('tbody td[data-column-key="amount"]');
      const badge = table?.querySelector<HTMLElement>('.taxpay-status-badge');
      const meta = table?.querySelector<HTMLElement>('.taxpay-transaction-summary__meta, .taxpay-transaction-summary__reference');
      const heading = document.querySelector<HTMLElement>('main .taxpayer-page-heading h1');
      if (!shell || !table || !th || !td || !amountCell || !badge || !heading) {
        throw new Error('Missing expected M01/M03 elements on History');
      }
      const shellCs = getComputedStyle(shell);
      const thCs = getComputedStyle(th);
      const tdCs = getComputedStyle(td);
      const amountCs = getComputedStyle(amountCell);
      const badgeCs = getComputedStyle(badge);
      const headingCs = getComputedStyle(heading);
      const primaryToken = getComputedStyle(document.documentElement)
        .getPropertyValue('--color-taxpay-primary')
        .trim()
        .toLowerCase();
      return {
        langAttr: shell.getAttribute('lang'),
        expectedLang,
        shellFont: shellCs.fontFamily,
        shellSize: parseFloat(shellCs.fontSize),
        shellWeight: Number(shellCs.fontWeight),
        headingWeight: Number(headingCs.fontWeight),
        thBg: thCs.backgroundColor,
        thColor: thCs.color,
        thWeight: Number(thCs.fontWeight),
        thSize: parseFloat(thCs.fontSize),
        tdColor: tdCs.color,
        tdWeight: Number(tdCs.fontWeight),
        tdSize: parseFloat(tdCs.fontSize),
        amountAlign: amountCs.textAlign,
        amountVariant: amountCs.fontVariantNumeric,
        badgeSize: parseFloat(badgeCs.fontSize),
        metaSize: meta ? parseFloat(getComputedStyle(meta).fontSize) : 14,
        primaryToken,
      };
    }, lang);

    expect(m01.langAttr).toBe(lang);
    if (lang === 'en') {
      expect(m01.shellFont.toLowerCase()).toContain('poppins');
    } else {
      expect(m01.shellFont.toLowerCase()).toContain('noto sans bengali');
    }
    expect(m01.shellSize).toBeGreaterThanOrEqual(16);
    expect(m01.shellWeight).toBe(400);
    expect(m01.headingWeight).toBeGreaterThanOrEqual(600);
    expect(m01.headingWeight).toBeLessThanOrEqual(700);
    expect(m01.thSize).toBe(16);
    expect(m01.thWeight).toBe(600);
    expect(m01.tdSize).toBe(16);
    expect(m01.tdWeight).toBe(400);
    expect(m01.badgeSize).toBeGreaterThanOrEqual(14);
    expect(m01.metaSize).toBeGreaterThanOrEqual(14);
    expect(m01.amountAlign).toBe('right');
    expect(m01.amountVariant).toContain('tabular-nums');
    expect(m01.primaryToken).toBe('#2c5ead');

    // M02 + M03 contrast checks: table header text vs header bg, body text vs white, muted text vs white
    expect(m01.thBg).toBe('rgb(243, 245, 248)');
    expect(contrastRatio(m01.thColor, m01.thBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(m01.tdColor, 'rgb(255, 255, 255)')).toBeGreaterThanOrEqual(7.0);

    // M02: Desktop left navigation selected vs inactive visual separation and contrast
    const navAudit = await page.evaluate(() => {
      const active = document.querySelector<HTMLButtonElement>('.taxpayer-reference-links > button[aria-current="page"]');
      const inactive = document.querySelector<HTMLButtonElement>('.taxpayer-reference-links > button:not([aria-current="page"])');
      if (!active || !inactive) throw new Error('Missing desktop left rail navigation buttons');
      const activeCs = getComputedStyle(active);
      const inactiveCs = getComputedStyle(inactive);
      const activeIcon = active.querySelector('svg');
      const inactiveIcon = inactive.querySelector('svg');
      return {
        activeBg: activeCs.backgroundColor,
        activeColor: activeCs.color,
        inactiveBg: inactiveCs.backgroundColor,
        inactiveColor: inactiveCs.color,
        activeIconColor: activeIcon ? getComputedStyle(activeIcon).color : '',
        inactiveIconColor: inactiveIcon ? getComputedStyle(inactiveIcon).color : '',
      };
    });
    expect(navAudit.activeBg).not.toBe(navAudit.inactiveBg);
    expect(navAudit.activeColor).not.toBe(navAudit.inactiveColor);
    expect(contrastRatio(navAudit.activeColor, navAudit.activeBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(navAudit.inactiveColor, 'rgb(255, 255, 255)')).toBeGreaterThanOrEqual(4.5);

    // M03: Semantic status badge consolidation (<= 3 distinct color groups while keeping distinct status labels)
    const statusAudit = await page.evaluate(() => {
      const badges = [...document.querySelectorAll<HTMLElement>('[data-testid="taxpayer-transaction-table"] .taxpay-status-badge')];
      const labels = new Set(badges.map((b) => (b.textContent ?? '').trim()).filter(Boolean));
      const styles = new Set(
        badges.map((b) => {
          const cs = getComputedStyle(b);
          return `${cs.backgroundColor}|${cs.color}`;
        }),
      );
      const contrasts = badges.map((b) => {
        const cs = getComputedStyle(b);
        return { text: (b.textContent ?? '').trim(), bg: cs.backgroundColor, color: cs.color };
      });
      return { count: badges.length, distinctLabels: labels.size, distinctColorGroups: styles.size, contrasts };
    });
    expect(statusAudit.count).toBeGreaterThan(0);
    expect(statusAudit.distinctLabels).toBeGreaterThanOrEqual(2);
    expect(statusAudit.distinctColorGroups).toBeLessThanOrEqual(3);
    for (const item of statusAudit.contrasts) {
      expect(contrastRatio(item.color, item.bg), `Status badge contrast for ${item.text}`).toBeGreaterThanOrEqual(4.5);
    }

    // M03: Desktop widths (1024, 1280, 1440) — zero document overflow AND zero unnecessary 6-column History overflow
    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const geo = await page.evaluate(() => {
        const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const vp = document.querySelector<HTMLElement>('.taxpayer-transaction-panel .taxpay-table-viewport');
        return {
          docOverflow,
          tableOverflow: vp ? vp.scrollWidth - vp.clientWidth : 0,
        };
      });
      expect(geo.docOverflow, `History doc overflow at ${width}px (${lang})`).toBeLessThanOrEqual(2);
      expect(geo.tableOverflow, `History 6-column table unnecessary overflow at ${width}px (${lang})`).toBeLessThanOrEqual(2);
    }

    // M03: Event Ledger desktop (1024, 1280, 1440) — zero unnecessary overflow after scoping legacy min-width:1480px
    await page.goto('/?action=ledger&demoUser=user1&lang=' + lang);
    const ledgerTable = page.getByTestId('event-ledger-table');
    await expect(ledgerTable).toBeVisible();
    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const geo = await page.evaluate(() => {
        const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const vp = document.querySelector<HTMLElement>('[data-testid="event-tax-ledger"] .taxpay-table-viewport');
        return {
          docOverflow,
          tableOverflow: vp ? vp.scrollWidth - vp.clientWidth : 0,
        };
      });
      expect(geo.docOverflow, `Ledger doc overflow at ${width}px (${lang})`).toBeLessThanOrEqual(2);
      expect(geo.tableOverflow, `Ledger 6-column table unnecessary overflow at ${width}px (${lang})`).toBeLessThanOrEqual(2);
    }

    // Responsive mobile card verification across 320, 375, 390, 430, 768px
    await page.goto('/?action=history&demoUser=user1&qaScenario=1&scenarioYear=2025-2026&lang=' + lang);
    await expect(page.locator('.taxpayer-transaction-panel')).toBeVisible();
    for (const width of [320, 375, 390, 430, 768]) {
      await page.setViewportSize({ width, height: 844 });
      if (width < 768) {
        await expect(page.getByTestId('taxpayer-transaction-mobile-cards')).toBeVisible();
      } else {
        await expect(page.getByTestId('taxpayer-transaction-table')).toBeVisible();
      }
      const mobileState = await page.evaluate((w) => {
        const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const card = document.querySelector<HTMLElement>('[data-testid="taxpayer-transaction-mobile-cards"] .taxpay-mobile-table-card');
        const table = document.querySelector<HTMLElement>('[data-testid="taxpayer-transaction-table"]');
        return {
          docOverflow,
          cardVisible: card ? getComputedStyle(card).display !== 'none' && card.getBoundingClientRect().height > 0 : false,
          tableVisible: table ? getComputedStyle(table).display !== 'none' && table.getBoundingClientRect().height > 0 : false,
          fieldCount: card ? card.querySelectorAll('.taxpay-mobile-table-card__field').length : 0,
          w,
        };
      }, width);
      expect(mobileState.docOverflow, `History overflow at ${width}px (${lang})`).toBeLessThanOrEqual(2);
      if (width < 768) {
        expect(mobileState.cardVisible, `Mobile cards visible at ${width}px`).toBe(true);
        expect(mobileState.fieldCount, `All 6 fields present on mobile card at ${width}px`).toBe(6);
      } else {
        expect(mobileState.tableVisible, `Table visible at ${width}px`).toBe(true);
      }
    }
  }
});

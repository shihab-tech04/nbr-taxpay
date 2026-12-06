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

test('B + C + D + E: Unified workspace page width, integrated table frames, short-height modal usability, and BN accessible copy', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs full desktop/mobile/short-height verification in one pass');
  test.setTimeout(180000);

  await mockActivitySql(page);

  // B — Unified page width & edge alignment across equivalent signed-in workspace pages at 1280px and 1440px
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const routes = [
      '/?action=taxpayer_home&demoUser=user1&lang=en',
      '/?action=history&demoUser=user1&qaScenario=1&scenarioYear=2025-2026&lang=en',
      '/?action=ledger&demoUser=user1&lang=en',
      '/?action=certificates&demoUser=user1&lang=en',
      '/?action=journey&demoUser=user1&lang=en',
      '/?action=corrections&demoUser=user1&lang=en',
    ];
    const measurements: Array<{ route: string; left: number; right: number; width: number; overflow: number }> = [];
    for (const route of routes) {
      await page.goto(route);
      const workspace = page.locator('[data-testid="user1-synthetic-workspace"]').first();
      await expect(workspace).toBeVisible();
      const box = await workspace.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return {
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(box.overflow, `Zero doc overflow on ${route} at ${width}px`).toBeLessThanOrEqual(2);
      if (width > 1400) {
        expect(box.width, `Workspace width <= 1300px at ${width}px on ${route}`).toBeLessThanOrEqual(1302);
      }
      measurements.push({ route, ...box });
    }
    const baseline = measurements[0];
    for (const sample of measurements.slice(1)) {
      expect(Math.abs(sample.left - baseline.left), `Left edge alignment (${sample.route} vs ${baseline.route}) at ${width}px`).toBeLessThanOrEqual(2);
      expect(Math.abs(sample.width - baseline.width), `Content width alignment (${sample.route} vs ${baseline.route}) at ${width}px`).toBeLessThanOrEqual(2);
    }
  }

  // C — Integrated table frame geometry: heading left + search/filter controls right inside one frame above column headers
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const [route, tableTestId] of [
    ['/?action=history&demoUser=user1&qaScenario=1&scenarioYear=2025-2026&lang=en', 'taxpayer-transaction-table'],
    ['/?action=ledger&demoUser=user1&lang=en', 'event-ledger-table'],
    ['/?action=certificates&demoUser=user1&lang=en', 'user1-document-table'],
  ] as const) {
    await page.goto(route);
    await expect(page.getByTestId(tableTestId)).toBeVisible();
    const frameCheck = await page.evaluate((tid) => {
      const table = document.querySelector<HTMLElement>(`[data-testid="${tid}"]`);
      const frame = table?.closest<HTMLElement>('.taxpay-office-register-frame');
      const toolbar = frame?.querySelector<HTMLElement>('.taxpay-office-register__toolbar');
      const title = toolbar?.querySelector<HTMLElement>('.taxpay-office-register__title');
      const actions = toolbar?.querySelector<HTMLElement>('.taxpay-office-register__actions');
      const thead = table?.querySelector<HTMLElement>('thead');
      if (!table || !frame || !toolbar || !title || !actions || !thead) {
        return { ok: false, reason: 'Missing integrated frame elements' };
      }
      const frameRect = frame.getBoundingClientRect();
      const toolbarRect = toolbar.getBoundingClientRect();
      const titleRect = title.getBoundingClientRect();
      const actionsRect = actions.getBoundingClientRect();
      const theadRect = thead.getBoundingClientRect();
      return {
        ok: true,
        toolbarInsideFrame: toolbarRect.left >= frameRect.left - 2 && toolbarRect.right <= frameRect.right + 2,
        titleLeftOfActions: titleRect.left < actionsRect.left,
        toolbarAboveThead: toolbarRect.bottom <= theadRect.top + 2,
        tableInsideFrame: table.getBoundingClientRect().right <= frameRect.right + 2,
      };
    }, tableTestId);
    expect(frameCheck.ok, `Integrated frame present for ${tableTestId}`).toBe(true);
    expect(frameCheck.toolbarInsideFrame, `Toolbar inside frame for ${tableTestId}`).toBe(true);
    expect(frameCheck.titleLeftOfActions, `Heading left of search/filters for ${tableTestId}`).toBe(true);
    expect(frameCheck.toolbarAboveThead, `Toolbar sits above table headers for ${tableTestId}`).toBe(true);
    expect(frameCheck.tableInsideFrame, `Table stays inside frame for ${tableTestId}`).toBe(true);
  }

  // D + E — Modal typography (no Manrope, weight <= 700), >= 44px touch targets, short-height usability (1280x500 & 375x500), Escape restore, and BN localized labels
  for (const lang of ['en', 'bn'] as const) {
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto('/?action=history&demoUser=user1&qaScenario=1&scenarioYear=2025-2026&lang=' + lang);
    const firstRow = page.getByTestId('taxpayer-transaction-table').locator('tbody tr').first();
    await expect(firstRow).toBeVisible();

    // Activate search filter to check E (BN localized active filter chips aria-labels)
    const searchInput = page.locator('.taxpay-office-register__search input[type="search"]').first();
    await searchInput.fill('2025');
    const activeFilters = page.locator('.taxpay-office-active-filters');
    await expect(activeFilters).toBeVisible();
    const filterA11y = await activeFilters.evaluate((el) => {
      const chip = el.querySelector<HTMLButtonElement>('.taxpay-office-active-filters__chip');
      return {
        groupLabel: el.getAttribute('aria-label') ?? '',
        chipLabel: chip?.getAttribute('aria-label') ?? '',
      };
    });
    if (lang === 'bn') {
      expect(filterA11y.groupLabel).not.toContain('Active table filters');
      expect(filterA11y.chipLabel).not.toContain('Remove filter:');
    } else {
      expect(filterA11y.groupLabel).toBe('Active table filters');
    }
    await searchInput.fill('');

    // Open transaction detail modal at short-height desktop (1280x500)
    await firstRow.click();
    const dialog = page.locator('.taxpay-modal[role="dialog"]').last();
    await expect(dialog).toBeVisible();
    const modalAudit = await dialog.evaluate(() => {
      const title = document.querySelector<HTMLElement>('.taxpay-modal__title');
      const header = document.querySelector<HTMLElement>('.taxpay-modal__header');
      const body = document.querySelector<HTMLElement>('.taxpay-modal__body');
      const closeBtn = document.querySelector<HTMLButtonElement>('.taxpay-modal__close');
      const dialogEl = document.querySelector<HTMLElement>('.taxpay-modal[role="dialog"]');
      if (!title || !header || !body || !closeBtn || !dialogEl) {
        throw new Error('Missing modal chrome elements');
      }
      const titleCs = getComputedStyle(title);
      const bodyCs = getComputedStyle(body);
      const closeRect = closeBtn.getBoundingClientRect();
      const dialogRect = dialogEl.getBoundingClientRect();
      return {
        titleFont: titleCs.fontFamily.toLowerCase(),
        titleWeight: Number(titleCs.fontWeight),
        closeWidth: Math.round(closeRect.width),
        closeHeight: Math.round(closeRect.height),
        closeLabel: closeBtn.getAttribute('aria-label') ?? '',
        dialogBottom: Math.round(dialogRect.bottom),
        viewportHeight: window.innerHeight,
        bodyOverflowY: bodyCs.overflowY,
      };
    });
    expect(modalAudit.titleFont, `Modal title must not use legacy Manrope (${lang})`).not.toContain('manrope');
    expect(modalAudit.titleWeight, `Modal title weight <= 700 (${lang})`).toBeLessThanOrEqual(700);
    expect(modalAudit.closeWidth, `Close button >= 44px wide`).toBeGreaterThanOrEqual(44);
    expect(modalAudit.closeHeight, `Close button >= 44px tall`).toBeGreaterThanOrEqual(44);
    expect(modalAudit.dialogBottom, `Short-height desktop modal fits within 500px viewport`).toBeLessThanOrEqual(modalAudit.viewportHeight + 1);
    expect(['auto', 'scroll']).toContain(modalAudit.bodyOverflowY);
    if (lang === 'bn') {
      expect(modalAudit.closeLabel, 'BN modal close label must be localized').not.toMatch(/close/i);
    }

    // Resize to short-height mobile (375x500) while modal is open
    await page.setViewportSize({ width: 375, height: 500 });
    const mobileModalFit = await dialog.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const closeBtn = el.querySelector<HTMLElement>('.taxpay-modal__close');
      const closeRect = closeBtn?.getBoundingClientRect();
      return {
        dialogBottom: Math.round(rect.bottom),
        dialogTop: Math.round(rect.top),
        closeVisible: Boolean(closeRect && closeRect.top >= 0 && closeRect.bottom <= window.innerHeight),
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        vh: window.innerHeight,
      };
    });
    expect(mobileModalFit.dialogBottom).toBeLessThanOrEqual(mobileModalFit.vh + 1);
    expect(mobileModalFit.dialogTop).toBeGreaterThanOrEqual(-1);
    expect(mobileModalFit.closeVisible).toBe(true);
    expect(mobileModalFit.docOverflow).toBeLessThanOrEqual(2);

    // Escape closes modal cleanly
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
});


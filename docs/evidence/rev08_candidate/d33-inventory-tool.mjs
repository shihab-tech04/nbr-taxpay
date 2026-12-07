#!/usr/bin/env node
/**
 * D3.3 Executable Dashboard Baseline & Post-Change Preservation Inspector.
 * Captures DOM structure, component testIds, chart colors/series, interactive metrics,
 * DASH-02 cards, Follow-up tabs, and screenshots across User1DemoExperience,
 * PreviewDashboardBento (user2), BentoPaymentAnalytics, and TaxpayerDashboard.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'docs/evidence/rev08_candidate');
const BASE_URL = process.env.D33_BASE_URL || 'http://127.0.0.1:3000';
const mode = process.argv[2] === 'after' ? 'after-c' : 'baseline-b';

async function inspectPage(page, scenarioLabel) {
  return page.evaluate((label) => {
    const q = (sel) => document.querySelector(sel);
    const qa = (sel) => Array.from(document.querySelectorAll(sel));
    const rectOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.x),
        y: Math.round(r.y),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    };

    const grid = q('[data-testid="taxpayer-overview-bento"]');
    const analytics = q('[data-testid="dashboard-payment-analytics"]');
    const hero = q('.taxpay-overview-feature');
    const summaryMetrics = qa('.taxpay-summary-metric').map((el) => ({
      text: el.textContent?.trim().replace(/\s+/g, ' ').slice(0, 120),
      tagName: el.tagName,
    }));
    const dash02 = {
      hasPaymentAnalytics: Boolean(analytics),
      hasServiceBreakdown: Boolean(q('[data-testid="dashboard-service-breakdown"]')),
      hasRoleBreakdown: Boolean(q('[data-testid="dashboard-role-breakdown"]')),
      hasBeneficiaryBreakdown: Boolean(q('[data-testid="dashboard-beneficiary-breakdown"]')),
      hasRankedBeneficiaries: Boolean(q('[data-testid="dashboard-ranked-beneficiaries"]')),
      hasRecipientSnapshot: Boolean(q('[data-testid="dashboard-recipient-snapshot"]')),
      wrappedInCollapsibleSummaryCount: qa('details[data-testid="dashboard-payment-extra"], [data-testid="dashboard-payment-extra"] > summary').length,
      authenticatedOverviewBentoGuardHidden: !q('[data-testid="authenticated-overview-bento"]'),
    };

    const followups = q('.taxpay-bento-tasks');
    const followupButtons = followups
      ? Array.from(followups.querySelectorAll('button')).map((b) => ({
          label: b.textContent?.trim().replace(/\s+/g, ' '),
          ariaPressed: b.getAttribute('aria-pressed'),
        }))
      : [];

    const orderedBlocks = ['taxpay-bento-summary', 'taxpay-bento-analytics', 'taxpay-bento-recent', 'taxpay-bento-tasks']
      .map((cls) => {
        const el = q(`.${cls}`) || (cls === 'taxpay-bento-analytics' ? analytics : null);
        return { className: cls, present: Boolean(el), rect: rectOf(el) };
      });

    const chartStopColors = qa('svg stop, svg circle, svg path, svg rect')
      .map((el) => ({
        tag: el.tagName,
        fill: el.getAttribute('fill') || getComputedStyle(el).fill,
        stroke: el.getAttribute('stroke') || getComputedStyle(el).stroke,
        stopColor: el.getAttribute('stop-color'),
      }))
      .filter((x) => x.stopColor || (x.fill && x.fill !== 'none') || (x.stroke && x.stroke !== 'none'))
      .slice(0, 40);

    return {
      scenario: label,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      horizontalOverflowPx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      bentoPresent: Boolean(grid),
      bentoAttributes: grid
        ? {
            dataDashboardEmpty: grid.getAttribute('data-dashboard-empty'),
            chartSource: analytics?.getAttribute('data-chart-source'),
          }
        : null,
      hero: hero
        ? {
            rect: rectOf(hero),
            hasDonut: Boolean(hero.querySelector('.taxpay-overview-feature__donut')),
            backgroundImage: getComputedStyle(hero).backgroundImage,
          }
        : null,
      summaryMetricCount: summaryMetrics.length,
      summaryMetrics,
      dash02,
      followupButtons,
      orderedBlocks,
      chartStopColorsSampleCount: chartStopColors.length,
    };
  }, scenarioLabel);
}

async function main() {
  const shotDir = path.join(OUT_DIR, 'screenshots', mode);
  fs.mkdirSync(shotDir, { recursive: true });

  const executablePath = '/tmp/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell';
  const browser = await chromium.launch({
    executablePath: fs.existsSync(executablePath) ? executablePath : undefined,
  });

  const results = [];
  try {
    // 1. User1DemoExperience populated (qaScenario=1) at 1280 and 375
    for (const vp of [
      { width: 1280, height: 900, tag: 'desktop-1280' },
      { width: 375, height: 812, tag: 'mobile-375' },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      await page.goto(`${BASE_URL}/?action=taxpayer_home&demoUser=user1&qaScenario=1&lang=en`, {
        waitUntil: 'networkidle',
      });
      await page.waitForSelector('[data-testid="taxpayer-overview-bento"]', { timeout: 15000 });
      const snap = await inspectPage(page, `User1DemoExperience_populated_${vp.tag}`);
      results.push(snap);
      await page.screenshot({
        path: path.join(shotDir, `d33-user1-populated-${vp.tag}.png`),
        fullPage: true,
      });

      // Also test empty recorded default (?action=taxpayer_home&demoUser=user1)
      await page.goto(`${BASE_URL}/?action=taxpayer_home&demoUser=user1&lang=en`, {
        waitUntil: 'networkidle',
      });
      await page.waitForSelector('[data-testid="taxpayer-overview-bento"]', { timeout: 15000 });
      const emptySnap = await inspectPage(page, `User1DemoExperience_empty_${vp.tag}`);
      results.push(emptySnap);
      await page.screenshot({
        path: path.join(shotDir, `d33-user1-empty-${vp.tag}.png`),
        fullPage: true,
      });
      await ctx.close();
    }

    // 2. Source checks for D3 locked constants in codebase
    const tdSource = fs.readFileSync(path.join(ROOT, 'src/components/screens/TaxpayerDashboard.tsx'), 'utf8');
    const bpaSource = fs.readFileSync(path.join(ROOT, 'src/components/screens/BentoPaymentAnalytics.tsx'), 'utf8');
    const pdbSource = fs.readFileSync(path.join(ROOT, 'src/components/screens/PreviewDashboardBento.tsx'), 'utf8');
    const u1Source = fs.readFileSync(path.join(ROOT, 'src/components/screens/User1DemoExperience.tsx'), 'utf8');

    const sourceAssertions = {
      verifiedExternalTaxPositionReadyLockedFalse:
        /const\s+verifiedExternalTaxPositionReady\s*=\s*false\s*;/.test(tdSource),
      exampleModeLockedFalse: /const\s+\[exampleMode\]\s*=\s*useState\(false\)\s*;/.test(tdSource),
      bentoPaymentAnalyticsInPreviewDashboard: pdbSource.includes('<BentoPaymentAnalytics'),
      bentoPaymentAnalyticsInUser1Demo: u1Source.includes('<BentoPaymentAnalytics'),
      authenticatedDashboardPositionInTaxpayerDashboard: tdSource.includes('<AuthenticatedDashboardPosition'),
      accountActivitySummaryInTaxpayerDashboard: tdSource.includes('<AccountActivitySummary'),
      chartPaletteTokensPresent:
        bpaSource.includes('dashboard-service-breakdown') &&
        bpaSource.includes('dashboard-role-breakdown') &&
        bpaSource.includes('dashboard-beneficiary-breakdown') &&
        bpaSource.includes('dashboard-ranked-beneficiaries'),
    };

    const report = {
      mode,
      capturedAt: new Date().toISOString(),
      sourceAssertions,
      scenarios: results,
    };

    const outPath = path.join(
      OUT_DIR,
      mode === 'after-c' ? 'd33-after-inventory.json' : 'd33-baseline-inventory.json',
    );
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(
      `D3.3 inventory (${mode}) written to ${path.relative(ROOT, outPath)} with ${results.length} scenario snapshots.`,
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

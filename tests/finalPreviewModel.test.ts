import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFinalPreviewGroups,
  buildJurisdictionLines,
  formatCompactJurisdictionValue,
  formatFinalPreviewWords,
} from '../src/utils/finalPreviewModel';

describe('finalPreviewModel', () => {
  it('normalizes redundant jurisdiction prefixes into compact Circle, Range, Zone values', () => {
    assert.equal(formatCompactJurisdictionValue('circle-1', 'circle', 'en'), '1');
    assert.equal(formatCompactJurisdictionValue('Taxes Circle 18', 'circle', 'en'), '18');
    assert.equal(formatCompactJurisdictionValue('Range-1', 'range', 'en'), '1');
    assert.equal(formatCompactJurisdictionValue('Tax Range Dhaka-2', 'range', 'en'), 'Dhaka-2');
    assert.equal(formatCompactJurisdictionValue('Taxes Zone 1', 'zone', 'en'), '1');
    assert.equal(formatCompactJurisdictionValue('Taxes Zone Dhaka-5', 'zone', 'en'), 'Dhaka-5');
    assert.equal(formatCompactJurisdictionValue('কর অঞ্চল ১', 'zone', 'bn'), '১');
    assert.equal(formatCompactJurisdictionValue('', 'zone', 'en'), 'Not available');
    assert.equal(formatCompactJurisdictionValue('Not available', 'circle', 'en'), 'Not available');
    assert.equal(formatCompactJurisdictionValue(null, 'range', 'bn'), 'পাওয়া যায়নি');
  });

  it('orders jurisdiction lines as Circle, Range, Zone in EN and BN', () => {
    const enLines = buildJurisdictionLines(
      { zone: 'Taxes Zone 1', circle: 'circle-1', range: 'Range-1' },
      'en',
    );
    assert.deepEqual(enLines, [
      { key: 'circle', label: 'Circle', value: '1' },
      { key: 'range', label: 'Range', value: '1' },
      { key: 'zone', label: 'Zone', value: '1' },
    ]);

    const bnLines = buildJurisdictionLines(
      { zone: 'Taxes Zone 8', circle: 'circle-8', range: 'Range-8' },
      'bn',
    );
    assert.deepEqual(bnLines, [
      { key: 'circle', label: 'সার্কেল', value: '8' },
      { key: 'range', label: 'রেঞ্জ', value: '8' },
      { key: 'zone', label: 'অঞ্চল', value: '8' },
    ]);
  });

  it('groups multi-taxpayer and multi-head preview allocations with masked TINs and classification badges', () => {
    const groups = buildFinalPreviewGroups(
      [
        {
          id: 'primary',
          name: 'Md. Arif Rahman',
          tin: '111111111111',
          classification: 'Individual',
          jurisdiction: { zone: 'Taxes Zone 1', circle: 'circle-1', range: 'Range-1' },
          lines: [
            {
              id: 'l1',
              headLabel: 'Sec. 68A — Advance tax on cigarette manufacturer',
              assessmentYear: '2026-27',
              amount: 800,
            },
            {
              id: 'l2',
              headLabel: 'Sec. 68A — Advance tax on cigarette manufacturer',
              assessmentYear: '2027-28',
              amount: 900,
            },
          ],
        },
        {
          id: 'p2',
          name: 'User 8',
          tin: '888888888888',
          classification: 'Individual',
          jurisdiction: { zone: 'Taxes Zone 8', circle: 'circle-8', range: 'Range-8' },
          lines: [
            {
              id: 'l3',
              headLabel: 'Sec. 68B — Advance tax for the owners of private motor car',
              assessmentYear: '2026-27',
              amount: 800,
            },
          ],
        },
        {
          id: 'empty',
          name: 'Ignored',
          tin: '   ',
          jurisdiction: {},
          lines: [],
        },
      ],
      'en',
    );

    assert.equal(groups.length, 2);
    assert.equal(groups[0].maskedTin, '111*********');
    assert.equal(groups[0].classification, 'Individual');
    assert.equal(groups[0].lines.length, 2);
    assert.equal(groups[1].maskedTin, '888*********');
    assert.equal(groups[1].jurisdictionLines[2].value, '8');

    const total = groups.flatMap(g => g.lines).reduce((acc, line) => acc + line.amount, 0);
    assert.equal(total, 2500);
    assert.equal(formatFinalPreviewWords(total, 'en'), 'Two Thousand Five Hundred Taka only');
    assert.equal(formatFinalPreviewWords(total, 'bn'), 'দুই হাজার পাঁচ শত টাকা মাত্র');
  });

  it('falls back to localized unverified label when classification is absent', () => {
    const [enGroup] = buildFinalPreviewGroups(
      [
        {
          id: 'p1',
          name: '',
          tin: '909000000018',
          classification: null,
          jurisdiction: {},
          lines: [{ id: 'l1', headLabel: 'Sec. 74 — Tax with Return', assessmentYear: '2026-27', amount: 100 }],
        },
      ],
      'en',
    );
    assert.equal(enGroup.name, 'Taxpayer');
    assert.equal(enGroup.classification, 'Unverified');

    const [bnGroup] = buildFinalPreviewGroups(
      [
        {
          id: 'p1',
          name: '',
          tin: '909000000018',
          classification: undefined,
          jurisdiction: {},
          lines: [{ id: 'l1', headLabel: 'ধারা ৭৪ — রিটার্নসহ কর', assessmentYear: '2026-27', amount: 100 }],
        },
      ],
      'bn',
    );
    assert.equal(bnGroup.name, 'করদাতা');
    assert.equal(bnGroup.classification, 'যাচাই হয়নি');
  });

  it('wraps details, total, and payer cards inside UnifiedFinalPreview across Income/Other, Gift, and Travel Tax flows', async () => {
    const { readFileSync } = await import('node:fs');
    const flows = [
      'src/components/screens/guest-payment/GuestPaymentReviewAndCheckout.tsx',
      'src/components/screens/gift-tax/GiftTaxReviewStep.tsx',
      'src/components/screens/TravelTax.tsx',
    ];
    for (const file of flows) {
      const src = readFileSync(file, 'utf8');
      const start = src.indexOf('<UnifiedFinalPreview');
      const end = src.indexOf('</UnifiedFinalPreview>');
      assert.ok(start >= 0 && end > start, `${file} must wrap final preview content in <UnifiedFinalPreview>`);
      const block = src.slice(start, end);
      assert.match(block, /<PaymentReviewDetails/, `${file} must render PaymentReviewDetails inside UnifiedFinalPreview`);
      assert.match(block, /<PaymentReviewTotal/, `${file} must render PaymentReviewTotal inside UnifiedFinalPreview`);
      assert.match(block, /<PaymentPayerDetails/, `${file} must render PaymentPayerDetails inside UnifiedFinalPreview`);
    }

    const css = readFileSync('src/styles/taxpay-final-preview.css', 'utf8');
    const sizes = [...css.matchAll(/font-size:\s*([0-9.]+)px/g)].map(match => Number(match[1]));
    assert.ok(sizes.length > 0, 'taxpay-final-preview.css should define font sizes');
    assert.ok(sizes.every(size => size >= 14), `Expected all final preview font sizes >= 14px, found: ${sizes.filter(s => s < 14).join(', ')}`);
  });
});

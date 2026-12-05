import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyPaymentRemarksInput,
  clampPaymentRemarksToLimit,
  isPaymentRemarksValid,
  limitChallanRemarks,
  MAX_CHALLAN_REMARKS_CHARACTERS,
  MAX_PAYMENT_REMARKS_CHARACTERS,
  MAX_PAYMENT_REMARKS_UTF8_BYTES,
  paymentRemarksCounter,
  paymentRemarksLabel,
  paymentRemarksLength,
  paymentRemarksLimitMessage,
  paymentRemarksOptionalLabel,
  paymentRemarksUtf8Bytes,
  paymentRemarksValidationMessage,
} from '../src/services/challanRemarks.ts';

test('challan remarks limit matches PostgreSQL Unicode character count', () => {
  const maximum = '😀'.repeat(MAX_CHALLAN_REMARKS_CHARACTERS);
  const overMaximum = maximum + '😀';

  assert.equal(Array.from(maximum).length, MAX_CHALLAN_REMARKS_CHARACTERS);
  assert.equal(maximum.length, MAX_CHALLAN_REMARKS_CHARACTERS * 2);
  assert.equal(limitChallanRemarks(maximum), maximum);
  assert.equal(limitChallanRemarks(overMaximum), maximum);
  assert.equal(Array.from(limitChallanRemarks(overMaximum)).length, MAX_CHALLAN_REMARKS_CHARACTERS);
});

test('challan remarks preserve Bengali text, line breaks and surrounding spaces', () => {
  const remarks = '  চালানের মন্তব্য\nবাংলা বিবরণ: করবর্ষ ২০২৬-২৭।  ';
  assert.equal(limitChallanRemarks(remarks), remarks);
});

test('M-03 new remarks: Unicode boundary 449/450/451, optionality, paste and selection replacement', () => {
  assert.equal(MAX_PAYMENT_REMARKS_CHARACTERS, 450);
  assert.equal(MAX_PAYMENT_REMARKS_UTF8_BYTES, 16000);
  assert.equal(isPaymentRemarksValid(''), true);

  for (const unit of ['a', 'ক', '😀']) {
    for (const length of [449, 450, 451]) {
      const value = unit.repeat(length);
      assert.equal(paymentRemarksLength(value), length);
      assert.equal(isPaymentRemarksValid(value), length <= 450);

      const pasted = applyPaymentRemarksInput('', value);
      assert.equal(paymentRemarksLength(pasted.value), Math.min(length, 450));
      assert.equal(pasted.prevented, length > 450);
      assert.equal(isPaymentRemarksValid(pasted.value), true);
    }

    // Typing a 451st character at the end of a 450-character value is prevented cleanly.
    const full = unit.repeat(450);
    const typedExtra = applyPaymentRemarksInput(full, full + unit);
    assert.equal(typedExtra.value, full);
    assert.equal(typedExtra.prevented, true);
  }

  // Selection replacement in the middle preserves prefix and suffix and clamps only inserted text.
  const base = 'START-' + 'ক'.repeat(438) + '-END';
  assert.equal(paymentRemarksLength(base), 448);
  const replaced = applyPaymentRemarksInput(base, 'START-' + '😀'.repeat(5) + 'ক'.repeat(438) + '-END');
  assert.equal(paymentRemarksLength(replaced.value), 450);
  assert.equal(replaced.prevented, true);
  assert.equal(replaced.value.startsWith('START-😀😀'), true);
  assert.equal(replaced.value.endsWith('-END'), true);
  assert.equal(clampPaymentRemarksToLimit('😀'.repeat(455)), '😀'.repeat(450));
});

test('M-03 historical over-limit remarks are never auto-truncated and allow shortening', () => {
  const oldDraft = 'ক'.repeat(900) + '\nHistorical reference';
  assert.equal(isPaymentRemarksValid(oldDraft), false);
  assert.equal(paymentRemarksUtf8Bytes(oldDraft) < MAX_PAYMENT_REMARKS_UTF8_BYTES, true);

  // Attempting to add more characters keeps the original historical text verbatim.
  const triedAppend = applyPaymentRemarksInput(oldDraft, oldDraft + 'x');
  assert.equal(triedAppend.value, oldDraft);
  assert.equal(triedAppend.prevented, true);

  // Shortening historical text is permitted without auto-truncating to 450.
  const shortened = oldDraft.slice(0, 600);
  const edited = applyPaymentRemarksInput(oldDraft, shortened);
  assert.equal(edited.value, shortened);
  assert.equal(edited.prevented, false);

  assert.equal(isPaymentRemarksValid(oldDraft.slice(0, 450)), true);
});

test('M-03 EN/BN labels, live counter and single validation message', () => {
  assert.equal(paymentRemarksLabel('en'), 'Payment remarks / Invoice reference');
  assert.equal(paymentRemarksLabel('bn'), 'পেমেন্টের মন্তব্য / ইনভয়েস রেফারেন্স');
  assert.equal(paymentRemarksOptionalLabel('en'), '(Optional)');
  assert.equal(paymentRemarksOptionalLabel('bn'), '(ঐচ্ছিক)');
  assert.equal(paymentRemarksCounter('a'.repeat(320), 'en'), '320/450');
  assert.equal(paymentRemarksCounter('ক'.repeat(320), 'bn'), '৩২০/৪৫০');
  assert.match(paymentRemarksLimitMessage('en'), /450/);
  assert.match(paymentRemarksLimitMessage('bn'), /৪৫০/);

  assert.equal(paymentRemarksValidationMessage('a'.repeat(450), 'en'), null);
  assert.match(
    paymentRemarksValidationMessage('a'.repeat(450), 'en', { prevented: true }) ?? '',
    /450/,
  );
  assert.match(
    paymentRemarksValidationMessage('ক'.repeat(451), 'bn') ?? '',
    /৪৫০/,
  );
});

test('M-03 Bengali IME composition commits complete conjuncts safely at Unicode limit', () => {
  // 'ক্ষ' = ক + ্ + ষ (3 code points), 'ত্র' = ত + ্ + র (3 code points).
  const prefix = 'ক'.repeat(446);
  const committed = applyPaymentRemarksInput(prefix, prefix + 'ক্ষত্র');
  assert.equal(committed.value, prefix + 'ক্ষত');
  assert.equal(paymentRemarksLength(committed.value), 450);
  assert.equal(committed.prevented, true);

  const fit = applyPaymentRemarksInput('ক'.repeat(447), 'ক'.repeat(447) + 'ক্ষ');
  assert.equal(fit.value, 'ক'.repeat(447) + 'ক্ষ');
  assert.equal(paymentRemarksLength(fit.value), 450);
  assert.equal(fit.prevented, false);
});

test('Group 22 removes obsolete NBR Notice inputs while retaining PaymentRemarksField and verifiedReference recovery', () => {
  const remarksField = readFileSync('src/components/ui/PaymentRemarksField.tsx', 'utf8');
  assert.match(remarksField, /onCompositionStart=\{handleCompositionStart\}/);
  assert.match(remarksField, /onCompositionEnd=\{handleCompositionEnd\}/);
  assert.match(remarksField, /data-testid="payment-remarks-counter"/);
  assert.match(remarksField, /justify-between/);
  assert.match(remarksField, /text-right/);

  const guestPayment = readFileSync('src/components/screens/GuestPayment.tsx', 'utf8');
  assert.doesNotMatch(guestPayment, /NBR Notice|Notice Reference<\/label>/i);
  assert.match(guestPayment, /<PaymentRemarksField\b/);
  assert.match(guestPayment, /findRestoredV11GuestNotice/);
  assert.match(guestPayment, /verifiedReference/);

  const wizard = readFileSync('src/components/screens/PaymentWizard.tsx', 'utf8');
  assert.doesNotMatch(wizard, /NBR Notice|Notice Reference<\/label>/i);
  assert.match(wizard, /<PaymentRemarksField\b/);

  const gift = readFileSync('src/components/screens/GiftTaxEntryModal.tsx', 'utf8');
  assert.doesNotMatch(gift, /NBR Notice|Notice Reference<\/label>/i);
  assert.match(gift, /<PaymentRemarksField\b/);

  const otherBatch = readFileSync('src/components/screens/OtherTaxBatchComposer.tsx', 'utf8');
  assert.doesNotMatch(otherBatch, /NBR Notice|Notice Reference<\/label>/i);
  assert.match(otherBatch, /\{remarks\}/);

  // PaymentRemarksField clears transient prevented state on external value changes (draft restore / Pay Again / switch).
  assert.match(remarksField, /lastCommittedValueRef/);
  // PaymentWizard and GiftTaxEntryModal avoid duplicate alert banners when remarks exceed 450 characters.
  assert.match(wizard, /paymentRemarks:\s*note\s*\|\|\s*undefined/);
  assert.doesNotMatch(gift, /Remarks may contain at most 450 characters/);
});

test('Group 22 boundary values: 0, 1, whitespace/newlines, combining marks, emoji and 16,000-byte UTF-8 safeguard', () => {
  assert.equal(paymentRemarksLength(''), 0);
  assert.equal(paymentRemarksCounter('', 'en'), '0/450');
  assert.equal(paymentRemarksCounter('', 'bn'), '০/৪৫০');
  assert.equal(isPaymentRemarksValid(' '), true);
  assert.equal(paymentRemarksLength('a'), 1);

  const multiline = 'Line 1\nLine 2\r\n\tবাংলা মন্তব্য 😀';
  assert.equal(isPaymentRemarksValid(multiline), true);
  assert.equal(applyPaymentRemarksInput('', multiline).value, multiline);

  // Combining mark sequence: 'e' + U+0301 counts as 2 Unicode code points (matches PostgreSQL char_length()).
  const combining = 'e\u0301'.repeat(225);
  assert.equal(paymentRemarksLength(combining), 450);
  assert.equal(isPaymentRemarksValid(combining), true);
  const combiningOverflow = applyPaymentRemarksInput(combining, combining + '\u0301');
  assert.equal(combiningOverflow.value, combining);
  assert.equal(combiningOverflow.prevented, true);

  // 16,000-byte UTF-8 safeguard rejects oversized historical payloads with an explicit byte error.
  const hugeHistorical = '😀'.repeat(4001);
  assert.equal(paymentRemarksUtf8Bytes(hugeHistorical) > MAX_PAYMENT_REMARKS_UTF8_BYTES, true);
  assert.equal(isPaymentRemarksValid(hugeHistorical), false);
  assert.match(paymentRemarksValidationMessage(hugeHistorical, 'en') ?? '', /16,000/);
  assert.match(paymentRemarksValidationMessage(hugeHistorical, 'bn') ?? '', /১৬,০০০/);
});



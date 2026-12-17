import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  SAMPLE_TIN_SUGGESTIONS,
  resolveDemoUserIdFromTin,
  sampleTinForUserNumber,
} from '../src/data/sampleTinSuggestions';

test('LG-01/02: TaxpayerLoginDialog uses shared 12-digit SegmentedTinInput with 30 fictional sample TINs and Login/Logout labels', () => {
  const login = readFileSync('src/components/screens/TaxpayerLoginDialog.tsx', 'utf8');
  const segmented = readFileSync('src/components/ui/SegmentedTinInput.tsx', 'utf8');
  const lookup = readFileSync('src/components/ui/TaxpayerTinLookup.tsx', 'utf8');

  assert.match(login, /SegmentedTinInput/);
  assert.match(login, /htmlFor="taxpayer-login-user-id"[\s\S]*?bn \? 'টিআইএন' : 'TIN'/);
  assert.match(login, /const showSampleTinSuggestions = true;/);
  assert.doesNotMatch(login, /Search taxpayer|TaxpayerTinSearchResultCard/);
  assert.match(lookup, /SegmentedTinInput/);
  assert.match(login, /role=\{showSampleTinSuggestions \? 'combobox' : undefined\}/);
  assert.match(segmented, /role=\{role\}/);

  assert.equal(SAMPLE_TIN_SUGGESTIONS.length, 30);
  assert.equal(sampleTinForUserNumber(1), '111111111111');
  assert.equal(sampleTinForUserNumber(10), '000000000000');
  assert.equal(sampleTinForUserNumber(11), '909000000011');
  assert.equal(sampleTinForUserNumber(30), '909000000030');
  assert.equal(resolveDemoUserIdFromTin('000000000000'), 'user10');
  assert.equal(resolveDemoUserIdFromTin('909000000030'), 'user30');
});

test('CT-01–04: Certificate omits standalone footer/timeline/duplicate beneficiaries, uses 1160px modal, and removes extra Print button', () => {
  const certDoc = readFileSync('src/components/common/PaymentCertificateDocument.tsx', 'utf8');
  const receiptView = readFileSync('src/components/common/ReceiptView.tsx', 'utf8');
  const user1Modals = readFileSync('src/components/screens/user1-demo/User1LedgerAndModals.tsx', 'utf8');
  const receivedReg = readFileSync('src/components/screens/ReceivedPaymentNoticeRegister.tsx', 'utf8');
  const certCss = readFileSync('src/styles/payment-certificate-document.css', 'utf8');

  assert.equal((certDoc.match(/<CertificateDocumentFooter/g) ?? []).length, 1);
  assert.doesNotMatch(receiptView, /Print certificate|সার্টিফিকেট প্রিন্ট/);
  assert.match(user1Modals, /selected\.sql\.receipts\.length \? \(/);
  assert.match(receivedReg, /loadSelectedCertificate&&mode&&ownerId\?<RecipientRegisterCertificate/);
  assert.match(receivedReg, /className=\{loadSelectedCertificate\?'receipt-modal':undefined\}/);
  assert.match(certCss, /\.taxpay-modal:has\(\.payment-certificate-document\)/);
  assert.match(certCss, /1160px/);
});

test('PV-01: Final Preview grouped table neutralizes generic row-card shadows, radius, and hover bands across rowSpan cells', () => {
  const previewCss = readFileSync('src/styles/taxpay-final-preview.css', 'utf8');
  assert.match(previewCss, /\.unified-final-preview__table-frame\s+table\.taxpay-unified-table/);
  assert.match(previewCss, /box-shadow:\s*none/);
  assert.match(previewCss, /border-radius:\s*0/);
  assert.match(previewCss, /\.unified-final-preview__row--new-group\s+td/);
  assert.match(previewCss, /\.unified-final-preview__row--continuation\s+td/);
});

test('RP-01: Received Payments modal uses 720px shell, 8px cards, 2-col metadata + full-width timestamp, and explicit empty state support', () => {
  const card = readFileSync('src/components/ui/ReceivedPaymentCardItem.tsx', 'utf8');
  const modal = readFileSync('src/components/screens/ReceivedPaymentCardsModal.tsx', 'utf8');
  const citizenCss = readFileSync('src/styles/taxpay-citizen.css', 'utf8');

  assert.match(card, /received-payment-card__field--full/);
  assert.match(card, /received-payment-card__actions[^\n]*justify-end/);
  assert.match(modal, /allowEmpty\?:\s*boolean/);
  assert.match(citizenCss, /--taxpay-modal-width-standard-md,\s*720px/);
  assert.match(citizenCss, /border-radius:\s*8px/);
  assert.doesNotMatch(citizenCss, /@media\s*\(min-width:\s*901px\)\s*\{\s*\.taxpay-citizen-shell\s+\.taxpay-modal\.received-payment-cards-modal/);
});

test('UX-01/02: Non-user1 taxpayer screens share User1 workspace baseline without raw User ID subtitles or hardcoded user1 literals', () => {
  const previewBento = readFileSync('src/components/screens/PreviewDashboardBento.tsx', 'utf8');
  const dashboard = readFileSync('src/components/screens/TaxpayerDashboard.tsx', 'utf8');
  const demoActivity = readFileSync('src/components/screens/DemoPaymentActivity.tsx', 'utf8');
  const taxLedger = readFileSync('src/components/screens/TaxLedger.tsx', 'utf8');
  const taxJourney = readFileSync('src/components/screens/TaxJourney.tsx', 'utf8');
  const certs = readFileSync('src/components/screens/CertificatesView.tsx', 'utf8');
  const builders = readFileSync('src/components/screens/user1-demo/user1ActivityBuilders.ts', 'utf8');

  assert.doesNotMatch(previewBento, /User ID:\s*'|ইউজার আইডি:/);
  assert.doesNotMatch(dashboard, /User ID|ইউজার আইডি/);
  assert.doesNotMatch(demoActivity, /description=\{`\$\{txt\('User ID'/);
  assert.match(demoActivity, /taxpayer-workspace/);
  assert.match(taxLedger, /taxpayer-workspace/);
  assert.match(taxJourney, /taxpayer-workspace/);
  assert.match(certs, /taxpayer-workspace/);
  assert.match(builders, /ownerId: string = 'user1'/);
  assert.match(builders, /ownerTin\?: string/);
});

test('GT: Hosted Gift Tax splits donorIdentityLoading from registration profileLoading while keeping facilitator binding strict', () => {
  const hook = readFileSync('src/components/screens/gift-tax/useGiftTaxRegistration.ts', 'utf8');
  const modal = readFileSync('src/components/screens/GiftTaxEntryModal.tsx', 'utf8');

  assert.match(hook, /const donorIdentityLoading = signedIn && \(identityLoading \|\| \(!ownPreview && registrationLoading\)\);/);
  assert.match(hook, /if \(!ownTin \|\| !ownName \|\| recovered \|\| donorIdentityLoading\) return;/);
  assert.match(modal, /\{!\(signedIn && donorIdentityLoading\) && partyLookup\('donor'\)\}/);
  assert.match(modal, /if \(profileLoading\)/);
});

test('DS-01/DS-02/DS-03: Shared 44x44 UiIconButton powers taxpayer & Gift Tax identity card actions with zero Withdraw claim button', () => {
  const controls = readFileSync('src/components/ui/Controls.tsx', 'utf8');
  const giftParty = readFileSync('src/components/screens/gift-tax/GiftTaxConfirmedPartyCard.tsx', 'utf8');
  const unifiedWorkspace = readFileSync('src/components/screens/UnifiedTaxpayerWorkspace.tsx', 'utf8');
  const travelWorkspace = readFileSync('src/components/screens/travel-tax/TravelTaxPassengerWorkspace.tsx', 'utf8');
  const savedPicker = readFileSync('src/components/screens/SavedBeneficiaryPicker.tsx', 'utf8');

  assert.match(controls, /export type ButtonVariant = 'primary' \| 'secondary' \| 'outline' \| 'quiet' \| 'danger';/);
  assert.match(controls, /export const UiIconButton\s*=/);
  assert.match(controls, /h-11 w-11 min-h-11 min-w-11/);
  assert.match(controls, /data-icon-only="true"/);

  assert.match(giftParty, /UiIconButton/);
  assert.match(giftParty, /<Pencil\b/);
  assert.match(giftParty, /<Trash2\b/);
  assert.doesNotMatch(giftParty, /gift-withdraw-exemption|Withdraw claim|onWithdrawClaim|claimRequested/);

  assert.match(unifiedWorkspace, /UiIconButton/);
  assert.match(travelWorkspace, /UiIconButton/);
  assert.match(savedPicker, /UiIconButton/);
});

test('DS-04/DS-06: Gift Tax Step 4 result uses shared confirmation primitives and portalled modal footer without hiding footer or duplicating Back', () => {
  const giftResult = readFileSync('src/components/screens/GiftTaxPaymentResult.tsx', 'utf8');
  const giftSample = readFileSync('src/components/screens/GiftTaxSampleDocument.tsx', 'utf8');
  const giftEntry = readFileSync('src/components/screens/GiftTaxEntryModal.tsx', 'utf8');
  const giftFooter = readFileSync('src/components/screens/gift-tax/GiftTaxModalFooter.tsx', 'utf8');

  assert.match(giftResult, /PaymentConfirmationLayout/);
  assert.match(giftResult, /PaymentConfirmationHeading/);
  assert.match(giftResult, /PaymentConfirmationOverview/);
  assert.match(giftResult, /WalkInResultBenefits/);
  assert.match(giftResult, /TaxPayModalFooterTarget/);
  assert.match(giftResult, /PaymentJourneyFooter/);

  assert.match(giftSample, /TaxPayModalFooterTarget/);
  assert.match(giftSample, /PaymentJourneyFooter/);

  assert.doesNotMatch(giftEntry, /hideFooter=\{step === 4\}/);
  assert.match(giftEntry, /resultDocumentOpen/);
  assert.match(giftEntry, /step === 4[\s\S]*resultDocumentOpen[\s\S]*setResultDocumentOpen\(false\)[\s\S]*undefined/);
  assert.match(giftFooter, /if \(step === 4\) return null;/);
});

test('REV6 regression guards: Login title, in-modal bounded Test accounts listbox, Payments heading, and external beneficiary profile links', () => {
  const login = readFileSync('src/components/screens/TaxpayerLoginDialog.tsx', 'utf8');
  const choice = readFileSync('src/components/screens/PaymentServiceChoiceDialog.tsx', 'utf8');
  const demoActivity = readFileSync('src/components/screens/DemoPaymentActivity.tsx', 'utf8');
  const user1Modals = readFileSync('src/components/screens/user1-demo/User1LedgerAndModals.tsx', 'utf8');

  assert.match(login, /'Log in to your Sohojkor account'/);
  assert.match(choice, /'Log in to your Sohojkor account'/);
  assert.match(login, /closest\('\.taxpay-modal'\)/);
  assert.match(login, /position:\s*dropdownLayout\.inDialog\s*\?\s*'absolute'\s*:\s*'fixed'/);
  assert.match(login, /taxpayer-login-recovery-row/);
  assert.match(login, /bn \? 'পরীক্ষামূলক অ্যাকাউন্ট' : 'Test accounts'/);
  assert.match(demoActivity, /txt\('Payments and transaction history',\s*'পেমেন্ট ও লেনদেনের ইতিহাস'\)/);

  assert.match(user1Modals, /data-testid="certificate-beneficiary-profile-links"/);
  assert.match(user1Modals, /Open beneficiary profile for/);
  const sqlCertBranch = user1Modals.slice(
    user1Modals.indexOf('selected.sql.receipts.length ? ('),
    user1Modals.indexOf("Original allocations unavailable; payment cannot be repeated."),
  );
  assert.doesNotMatch(sqlCertBranch, /<StatusHistoryTimeline|renderBeneficiaries/);
});


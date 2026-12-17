import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  acquireModalScrollLock,
  computeOverlayZIndex,
  createModalStackController,
  findActiveBlockingSubOverlay,
  findSiblingBlockingSubOverlay,
  getModalFocusableElements,
  hasBlockingSubOverlay,
  isFocusInExternalModalPopup,
  resolveModalTabTarget,
  syncModalInert,
  type FocusableElementLike,
  type InertElementLike,
  type ScrollLockDocumentLike,
} from '../src/services/modalStack.ts';

function createMockDoc(): ScrollLockDocumentLike {
  return {
    documentElement: {
      style: { overflow: '', overscrollBehavior: '' },
    },
    body: {
      style: { overflow: 'auto', overscrollBehavior: 'auto' },
    },
  };
}

function createMockElement({
  isOverlay = false,
  hasBlockingChild = false,
  inert = false,
  ariaHidden = null,
  children,
}: {
  isOverlay?: boolean;
  hasBlockingChild?: boolean;
  inert?: boolean;
  ariaHidden?: string | null;
  children?: InertElementLike[];
} = {}): InertElementLike {
  let currentAriaHidden = ariaHidden;
  const el: InertElementLike = {
    inert,
    children,
    getAttribute: name => (name === 'aria-hidden' ? currentAriaHidden : null),
    setAttribute: (name, value) => {
      if (name === 'aria-hidden') currentAriaHidden = value;
    },
    removeAttribute: name => {
      if (name === 'aria-hidden') currentAriaHidden = null;
    },
    classList: {
      contains: token => isOverlay && token === 'taxpay-modal__overlay',
    },
    querySelector: () => (hasBlockingChild ? {} : null),
  };
  if (children) {
    for (const child of children) {
      child.parentElement = el;
    }
  }
  return el;
}

describe('modalStack controller & z-index', () => {
  it('tracks LIFO stacking order and topmost modal', () => {
    const controller = createModalStackController();
    let notifications = 0;
    const unsubscribe = controller.subscribe(() => {
      notifications += 1;
    });

    controller.register('modal-a');
    assert.equal(controller.isTopmost('modal-a'), true);
    assert.equal(controller.getIndex('modal-a'), 0);
    assert.equal(computeOverlayZIndex(controller.getIndex('modal-a')), 120);

    controller.register('modal-b');
    assert.equal(controller.isTopmost('modal-a'), false);
    assert.equal(controller.isTopmost('modal-b'), true);
    assert.equal(computeOverlayZIndex(controller.getIndex('modal-b')), 121);

    // Duplicate register is a no-op
    controller.register('modal-b');
    assert.deepEqual(controller.getOrder(), ['modal-a', 'modal-b']);

    controller.unregister('modal-b');
    assert.equal(controller.isTopmost('modal-a'), true);
    assert.equal(controller.isTopmost('modal-b'), false);

    controller.unregister('modal-a');
    assert.deepEqual(controller.getOrder(), []);
    assert.equal(notifications, 4);
    unsubscribe();
  });

  it('clamps stacked z-index below auth overlays (1150)', () => {
    assert.equal(computeOverlayZIndex(0), 120);
    assert.equal(computeOverlayZIndex(10), 130);
    assert.equal(computeOverlayZIndex(5000), 1100);
  });
});

describe('acquireModalScrollLock', () => {
  it('ref-counts nested scroll locks and restores exact original styles when last modal closes', () => {
    const doc = createMockDoc();
    const releaseA = acquireModalScrollLock(doc);
    assert.equal(doc.documentElement.style.overflow, 'hidden');
    assert.equal(doc.documentElement.style.overscrollBehavior, 'contain');
    assert.equal(doc.body.style.overflow, 'hidden');
    assert.equal(doc.body.style.overscrollBehavior, 'contain');

    const releaseB = acquireModalScrollLock(doc);
    releaseA();
    // Modal B is still open: lock must remain active
    assert.equal(doc.documentElement.style.overflow, 'hidden');
    assert.equal(doc.body.style.overflow, 'hidden');

    // Double-release of A is idempotent
    releaseA();
    assert.equal(doc.body.style.overflow, 'hidden');

    releaseB();
    assert.equal(doc.documentElement.style.overflow, '');
    assert.equal(doc.documentElement.style.overscrollBehavior, '');
    assert.equal(doc.body.style.overflow, 'auto');
    assert.equal(doc.body.style.overscrollBehavior, 'auto');
  });
});

describe('syncModalInert', () => {
  it('marks background chrome inert, respects pre-existing inert, isolates covered modal, and restores on close', () => {
    const header = createMockElement();
    const rail = createMockElement();
    const main = createMockElement();
    const hiddenFooter = createMockElement({ inert: true, ariaHidden: 'true' });
    const modalA = createMockElement({ isOverlay: true });
    const modalB = createMockElement({ isOverlay: true });
    const container = { children: [header, rail, main, hiddenFooter, modalA, modalB] };

    syncModalInert(container, modalB);
    assert.equal(header.inert, true);
    assert.equal(header.getAttribute?.('aria-hidden'), 'true');
    assert.equal(rail.inert, true);
    assert.equal(main.inert, true);
    assert.equal(hiddenFooter.inert, true);
    assert.equal(modalA.inert, true);
    assert.equal(modalA.getAttribute?.('aria-hidden'), 'true');
    assert.equal(modalB.inert, false);
    assert.equal(modalB.getAttribute?.('aria-hidden'), null);

    // Close modalB while modalA remains open
    container.children = [header, rail, main, hiddenFooter, modalA];
    syncModalInert(container, modalA);
    assert.equal(header.inert, true);
    assert.equal(main.inert, true);
    assert.equal(modalA.inert, false);
    assert.equal(modalA.getAttribute?.('aria-hidden'), null);

    // Close modalA: pre-existing inert element remains inert; others restore to false
    container.children = [header, rail, main, hiddenFooter];
    syncModalInert(container, null);
    assert.equal(header.inert, false);
    assert.equal(header.getAttribute?.('aria-hidden'), null);
    assert.equal(rail.inert, false);
    assert.equal(main.inert, false);
    assert.equal(hiddenFooter.inert, true);
    assert.equal(hiddenFooter.getAttribute?.('aria-hidden'), 'true');
  });

  it('restores live responsive chrome inert intent rather than stale pre-modal state', () => {
    const header = createMockElement({ inert: true });
    const read = header.getAttribute!;
    let ownInert = 'true';
    header.getAttribute = name => name === 'data-taxpay-own-inert' ? ownInert : read(name);
    const background = createMockElement({ inert: true, ariaHidden: 'true' });
    const modal = createMockElement({ isOverlay: true });
    const container = { children: [header, background, modal] };
    syncModalInert(container, modal);
    // The header expands while covered. Modal isolation still wins.
    ownInert = 'false';
    header.inert = false;
    syncModalInert(container, modal);
    assert.equal(header.inert, true);
    assert.equal(header.getAttribute?.('aria-hidden'), 'true');
    syncModalInert(container, null);
    assert.equal(header.inert, false);
    assert.equal(header.getAttribute?.('aria-hidden'), null);
    assert.equal(background.inert, true);
    // The reverse transition must not make compact chrome interactive.
    syncModalInert(container, modal);
    ownInert = 'true';
    syncModalInert(container, modal);
    syncModalInert(container, null);
    assert.equal(header.inert, true);
    assert.equal(background.inert, true);
  });

  it('isolates a blocking confirmation inside <main> or inside a modal without exempting background siblings', () => {
    const header = createMockElement();
    const pageHero = createMockElement();
    const pageTable = createMockElement({ inert: true });
    const nestedSubOverlay: InertElementLike = {
      inert: false,
      classList: { contains: () => false },
      matches: () => true,
      querySelector: () => null,
    };
    const mainWithDiscard: InertElementLike = {
      inert: false,
      children: [pageHero, pageTable, nestedSubOverlay],
      classList: { contains: () => false },
      querySelector: () => nestedSubOverlay,
    };
    pageHero.parentElement = mainWithDiscard;
    pageTable.parentElement = mainWithDiscard;
    nestedSubOverlay.parentElement = mainWithDiscard;

    const modalHeader = createMockElement();
    const modalForm = createMockElement();
    const modalFooter = createMockElement();
    const modalBody = createMockElement({ children: [modalForm] });
    const modalDialog = createMockElement({ children: [modalHeader, modalBody, modalFooter] });
    const modal: InertElementLike = {
      inert: false,
      children: [modalDialog],
      classList: { contains: token => token === 'taxpay-modal__overlay' },
      querySelector: () => null,
    };
    modalDialog.parentElement = modal;

    const container = { children: [header, mainWithDiscard, modal] };

    // When a sibling blocking confirmation inside <main> is active:
    // - background siblings inside <main> (pageHero, pageTable) and the covered modal are inert
    // - only nestedSubOverlay (and its required ancestor spine mainWithDiscard) stay non-inert
    syncModalInert(container, modal);
    assert.equal(header.inert, true);
    assert.equal(modal.inert, true);
    assert.equal(mainWithDiscard.inert, false);
    assert.equal(pageHero.inert, true);
    assert.equal(pageTable.inert, true);
    assert.equal(nestedSubOverlay.inert, false);
    assert.equal(findSiblingBlockingSubOverlay(container, modal), nestedSubOverlay);
    assert.equal(findActiveBlockingSubOverlay(container, modal), nestedSubOverlay);

    // When the confirmation inside <main> closes, <main> becomes inert and modal becomes interactive;
    // pageHero and pre-existing inert pageTable restore their original states
    mainWithDiscard.children = [pageHero, pageTable];
    mainWithDiscard.querySelector = () => null;
    syncModalInert(container, modal);
    assert.equal(header.inert, true);
    assert.equal(mainWithDiscard.inert, true);
    assert.equal(pageHero.inert, false);
    assert.equal(pageTable.inert, true);
    assert.equal(modal.inert, false);
    assert.equal(findSiblingBlockingSubOverlay(container, modal), null);

    // Now open an in-modal blocking confirmation (e.g. payment-draft-exit-overlay inside modalBody)
    const inModalConfirm: InertElementLike = {
      inert: false,
      parentElement: modalBody,
      classList: { contains: () => false },
      matches: () => true,
      querySelector: () => null,
    };
    modalBody.children = [modalForm, inModalConfirm];
    modal.querySelector = () => inModalConfirm;

    syncModalInert(container, modal);
    assert.equal(header.inert, true);
    assert.equal(mainWithDiscard.inert, true);
    assert.equal(modal.inert, false);
    assert.equal(modalHeader.inert, true);
    assert.equal(modalFooter.inert, true);
    assert.equal(modalForm.inert, true);
    assert.equal(inModalConfirm.inert, false);
    assert.equal(findActiveBlockingSubOverlay(container, modal), inModalConfirm);

    // Close the in-modal confirmation: modalHeader, modalFooter, and modalForm become interactive again
    modalBody.children = [modalForm];
    modal.querySelector = () => null;
    syncModalInert(container, modal);
    assert.equal(modalHeader.inert, false);
    assert.equal(modalFooter.inert, false);
    assert.equal(modalForm.inert, false);
    assert.equal(mainWithDiscard.inert, true);
  });
});

describe('sub-overlay detection & focus trap resolution', () => {
  it('detects blocking document sub-overlays, nested alertdialogs, and external portal popups', () => {
    assert.equal(hasBlockingSubOverlay({ querySelector: () => ({}) }, null), true);
    assert.equal(hasBlockingSubOverlay({ querySelector: () => null }, { querySelector: () => ({}) }), true);
    assert.equal(hasBlockingSubOverlay({ querySelector: () => null }, { querySelector: () => null }), false);

    assert.equal(
      isFocusInExternalModalPopup({ focus: () => {}, closest: selector => (selector.includes('data-searchable-popup-id') ? {} : null) }),
      true
    );
    assert.equal(isFocusInExternalModalPopup({ focus: () => {}, closest: () => null }), false);
  });

  it('filters hidden/inert controls and wraps Tab/Shift+Tab inside the modal', () => {
    const closeBtn: FocusableElementLike = { focus: () => {}, getClientRects: () => ({ length: 1 }), closest: () => null };
    const hiddenInput: FocusableElementLike = { focus: () => {}, getClientRects: () => ({ length: 0 }), closest: () => null };
    const inertBtn: FocusableElementLike = { focus: () => {}, getClientRects: () => ({ length: 1 }), closest: () => ({}) };
    const submitBtn: FocusableElementLike = { focus: () => {}, getClientRects: () => ({ length: 1 }), closest: () => null };
    const dialog: FocusableElementLike & { querySelectorAll: () => FocusableElementLike[] } = {
      focus: () => {},
      querySelectorAll: () => [closeBtn, hiddenInput, inertBtn, submitBtn],
    };

    const candidates = getModalFocusableElements(dialog);
    assert.deepEqual(candidates, [closeBtn, submitBtn]);

    assert.equal(resolveModalTabTarget(candidates, submitBtn, false, dialog), closeBtn);
    assert.equal(resolveModalTabTarget(candidates, closeBtn, true, dialog), submitBtn);
    assert.equal(resolveModalTabTarget(candidates, closeBtn, false, dialog), null);
    assert.equal(resolveModalTabTarget([], closeBtn, false, dialog), dialog);
    assert.equal(resolveModalTabTarget(candidates, null, false, dialog), closeBtn);
    assert.equal(resolveModalTabTarget(candidates, null, true, dialog), submitBtn);
  });
});

describe('Group 26 & 28 modal, card, and notification certificate footer contracts', () => {
  it('keeps ReceivedPaymentCardsModal top-close-only on card list with Dhaka timestamp, reusable card item, reporting guard, and right-aligned Report/View certificate buttons', () => {
    const modalSource = readFileSync('src/components/screens/ReceivedPaymentCardsModal.tsx', 'utf8');
    const cardItemSource = readFileSync('src/components/ui/ReceivedPaymentCardItem.tsx', 'utf8');
    assert.match(modalSource, /hideFooter=\{caseTarget\?false:!active\|\|\(!receipt&&!unavailable\)\}/);
    assert.match(modalSource, /timeZone:\s*'Asia\/Dhaka'/);
    assert.match(modalSource, /ReceivedPaymentCardItem/);
    assert.match(modalSource, /canReportReceivedPayment/);
    assert.match(modalSource, /chooseCase\(card,'report'\)/);
    assert.match(modalSource, /void open\(card\)/);
    assert.match(modalSource, /triggers\.current\.get\(triggerId\.current\)\?\.focus\(\{preventScroll:true\}\)/);
    assert.match(cardItemSource, /received-payment-card__actions[^\n]*justify-end/);
    assert.match(cardItemSource, /receipt-view__action--secondary/);
    assert.match(cardItemSource, /receipt-view__action--primary/);
  });

  it('keeps notification certificate footer unified right-aligned (Report + Download secondary left of Apply primary) and register detail modal single-owner', () => {
    const receiptView = readFileSync('src/components/common/ReceiptView.tsx', 'utf8');
    assert.match(receiptView, /receivedNotificationActions\s*\?\s*\(/);
    assert.match(receiptView, /receipt-view__actions--unified receipt-view__actions--notification/);
    assert.match(receiptView, /receivedNotificationActions\.onReport/);
    assert.match(receiptView, /receivedNotificationActions\.onCorrection/);
    assert.match(receiptView, /ReceivedRegisterActionRow/);
    assert.doesNotMatch(receiptView, /Print certificate/);
    const exportEngine = readFileSync('src/services/universalCertificateExport.ts', 'utf8');
    assert.match(exportEngine, /export async function printUniversalCertificate/);

    const registerSource = readFileSync('src/components/screens/ReceivedPaymentNoticeRegister.tsx', 'utf8');
    assert.match(registerSource, /ReceivedRegisterActionRow/);
    assert.doesNotMatch(registerSource, /Request correction/);

    const reportSource = readFileSync('src/components/screens/PreviewReceivedPaymentReport.tsx', 'utf8');
    assert.match(reportSource, /receipt-view__actions receipt-view__actions--unified/);
    assert.match(reportSource, /receipt-view__action--icon-mobile/);

    const correctionSource = readFileSync('src/components/screens/CorrectionRequests.tsx', 'utf8');
    assert.match(correctionSource, /receipt-view__actions receipt-view__actions--unified/);

    const certificatesSource = readFileSync('src/components/screens/CertificatesView.tsx', 'utf8');
    assert.match(certificatesSource, /receipt-view__actions receipt-view__actions--unified no-print/);
    assert.match(certificatesSource, /receipt-view__action--icon-mobile/);
  });

  it('maintains portal, keyboard, scroll-lock, safe-area, mobile icon-only secondary footer actions, >= 14px footer font sizes, and print modal rules', () => {
    const modal = readFileSync('src/components/ui/TaxPayModal.tsx', 'utf8');
    assert.match(modal, /createPortal\(/);
    assert.match(modal, /sharedModalStack\.register\(modalId\)/);
    assert.match(modal, /acquireModalScrollLock\(document\)/);
    assert.match(modal, /syncModalInert\(/);
    assert.match(modal, /previous\.focus\(\{ preventScroll: true \}\)/);

    const css = readFileSync('src/styles/taxpay-citizen.css', 'utf8');
    assert.match(css, /\.taxpay-modal\.received-payment-cards-modal/);
    assert.match(css, /\.receipt-view__actions--unified/);
    assert.match(css, /\.receipt-view__action--icon-mobile/);
    assert.match(css, /@media\s*\(max-width:\s*430px\)/);
    assert.match(css, /env\(safe-area-inset-bottom\)/);
    assert.match(css, /@media\s+print\s*\{[\s\S]*receipt-view__actions\s*\{\s*display:\s*none!important\s*\}/);
    assert.doesNotMatch(css, /\.receipt-view__actions--(?:unified|register)[^{]*\{[^}]*font-size:\s*(?:12|13)px/);
  });
});




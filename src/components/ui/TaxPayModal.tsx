import React, { createContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { registerPaymentModalActivity } from '../../services/paymentModalActivity';
import {
  BLOCKING_SUB_OVERLAY_SELECTOR,
  acquireModalScrollLock,
  computeOverlayZIndex,
  findActiveBlockingSubOverlay,
  getModalFocusableElements,
  hasBlockingSubOverlay,
  isFocusInExternalModalPopup,
  resolveModalTabTarget,
  sharedModalStack,
  syncModalInert,
  type FocusableElementLike,
} from '../../services/modalStack';

/** Portal target for workflow-owned footer actions; the modal still owns its close control. */
export const TaxPayModalFooterTarget = createContext<HTMLDivElement | null>(null);
/** Only payment workflows register a verified, owner-scoped draft save action. */
export type PaymentDraftExitAction = () => Promise<void>;
export const PaymentDraftExitContext = createContext<((action: PaymentDraftExitAction | null) => void) | null>(null);

export interface TaxPayModalProps {
  title: string;
  onClose: () => void;
  /** Optional separate backdrop policy: payment drafts must not close by accident. */
  onBackdropClose?: () => void;
  registerDraftExit?: (action: PaymentDraftExitAction | null) => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  closeIconLabel?: string;
  className?: string;
  service?: string;
  onBack?: () => void;
  backLabel?: string;
  /** Stable workflow identity while the visible title changes per step. */
  ariaLabel?: string;
  /** Animate compact content-height changes without changing payment-stage scrolling. */
  animateSize?: boolean;
  /** Current inner screen; re-observe when the screen's element changes. */
  motionKey?: string;
  /** Focus the first meaningful form control; otherwise the header close button receives focus. */
  initialFocusSelector?: string;
  /** Read-only information dialogs may omit an otherwise empty action footer. */
  hideFooter?: boolean;
  /** Only the four payment stages use the progressive modal shell. */
  progress?: {
    current: number; total: number; label?: string; subtitle?: string;
    accessibilityLabel?: string; accessibilityValueText?: string;
  };
}

/**
 * Shared TaxPay modal shell.
 * Portals to the shell root so viewport backdrop, centering, scroll lock,
 * inert background isolation, and nested stacking stay independent of caller containers.
 */
export function TaxPayModal({
  title,
  onClose,
  onBackdropClose,
  registerDraftExit,
  children,
  footer,
  closeIconLabel,
  className = '',
  service,
  onBack,
  backLabel,
  ariaLabel,
  animateSize = false,
  motionKey,
  initialFocusSelector,
  hideFooter = false,
  progress,
}: TaxPayModalProps) {
  const titleId = useId();
  const modalId = useId();
  const portalAnchorRef = useRef<HTMLSpanElement>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [stackTick, setStackTick] = useState(0);
  const [footerTarget, setFooterTarget] = useState<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const lastModalFocusRef = useRef<HTMLElement | null>(null);
  const capturedFocusRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropCloseRef = useRef(onBackdropClose);
  backdropCloseRef.current = onBackdropClose;
  const initialFocusSelectorRef = useRef(initialFocusSelector);
  initialFocusSelectorRef.current = initialFocusSelector;

  // Every payment stage starts at its own heading and first controls.
  // Keep the modal scroll position from the previous, taller stage from
  // hiding the next stage's first category on small screens.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (progress && body) body.scrollTop = 0;
  }, [progress?.current]);

  // Keep background account notifications queued throughout payment, including
  // checkout/result steps which have no progress bar.
  const ownsPaymentActivity = Boolean(progress) || service === 'gift' || service === 'travel' || service === 'payment-choice' || service === 'parallel-taxpayer-draft';
  useLayoutEffect(() => ownsPaymentActivity ? registerPaymentModalActivity() : undefined, [ownsPaymentActivity]);

  // Capture trigger focus before portaling mounts and resolve the nearest .taxpay-citizen-shell host.
  useLayoutEffect(() => {
    if (!capturedFocusRef.current) {
      capturedFocusRef.current = true;
      previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    const host = portalAnchorRef.current?.closest<HTMLElement>('.taxpay-citizen-shell') ?? document.body;
    setPortalTarget(current => (current === host ? current : host));
  }, []);

  // Maintain LIFO stack membership so stacked modals get ordered z-index and single backdrop.
  useLayoutEffect(() => {
    if (!portalTarget) return;
    sharedModalStack.register(modalId);
    const unsubscribe = sharedModalStack.subscribe(() => setStackTick(tick => tick + 1));
    return () => {
      unsubscribe();
      sharedModalStack.unregister(modalId);
    };
  }, [modalId, portalTarget]);

  const stackIndex = sharedModalStack.getIndex(modalId);
  const isTopmost = sharedModalStack.isTopmost(modalId) || stackIndex === -1;
  void stackTick;

  // Synchronize inert background isolation, ref-counted viewport scroll lock, and keyboard focus.
  useEffect(() => {
    if (!portalTarget) return;

    const releaseScrollLock = acquireModalScrollLock(document);

    const findTopOverlay = (exclude?: HTMLElement | null) => {
      const order = sharedModalStack.getOrder();
      for (let i = order.length - 1; i >= 0; i -= 1) {
        const targetId = order[i];
        const match = Array.from(portalTarget.children).find(
          (child): child is HTMLElement =>
            child instanceof HTMLElement &&
            child !== exclude &&
            child.classList.contains('taxpay-modal__overlay') &&
            child.getAttribute('data-modal-id') === targetId
        );
        if (match) return match;
      }
      return null;
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        overlayRef.current?.contains(target) &&
        !target.closest(BLOCKING_SUB_OVERLAY_SELECTOR)
      ) {
        lastModalFocusRef.current = target;
      }
    };
    portalTarget.addEventListener('focusin', onFocusIn);

    const handledSubOverlays = new WeakSet<Element>();
    let hadBlockingSubOverlay = false;

    const syncInertForCurrentTop = () => {
      const topOverlay = findTopOverlay();
      const activeSubOverlay = findActiveBlockingSubOverlay(portalTarget, topOverlay) as HTMLElement | null;

      if (activeSubOverlay && !hadBlockingSubOverlay) {
        const currentActive = document.activeElement;
        if (
          currentActive instanceof HTMLElement &&
          overlayRef.current?.contains(currentActive) &&
          !activeSubOverlay.contains(currentActive)
        ) {
          lastModalFocusRef.current = currentActive;
        }
      }

      syncModalInert(portalTarget, topOverlay);

      if (activeSubOverlay) {
        hadBlockingSubOverlay = true;
        if (!handledSubOverlays.has(activeSubOverlay)) {
          handledSubOverlays.add(activeSubOverlay);
          if (!activeSubOverlay.contains(document.activeElement)) {
            const target =
              activeSubOverlay.querySelector<HTMLElement>('[role="alertdialog"] button:not([disabled]), button:not([disabled])') ??
              getModalFocusableElements(activeSubOverlay)[0];
            target?.focus();
          }
        }
      } else if (hadBlockingSubOverlay) {
        hadBlockingSubOverlay = false;
        if (
          sharedModalStack.isTopmost(modalId) &&
          overlayRef.current &&
          topOverlay === overlayRef.current &&
          !hasBlockingSubOverlay(document, overlayRef.current)
        ) {
          const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          if (
            !active ||
            active === document.body ||
            (!overlayRef.current.contains(active) &&
              !isFocusInExternalModalPopup(active))
          ) {
            const savedFocus =
              lastModalFocusRef.current?.isConnected &&
              overlayRef.current.contains(lastModalFocusRef.current) &&
              !lastModalFocusRef.current.closest('[inert], [hidden], [aria-hidden="true"]')
                ? lastModalFocusRef.current
                : null;
            (savedFocus ?? closeRef.current ?? dialogRef.current)?.focus({ preventScroll: true });
          }
        }
      }
    };
    syncInertForCurrentTop();

    const observer = new MutationObserver(() => {
      syncInertForCurrentTop();
    });
    // React-owned responsive chrome may change inert during a modal. Reapply
    // the background lock on that declaration's change; do not observe our
    // own inert/aria-hidden writes (which would create an observer loop).
    observer.observe(portalTarget, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-taxpay-own-inert'] });

    const initialControl = initialFocusSelectorRef.current
      ? dialogRef.current?.querySelector<HTMLElement>(initialFocusSelectorRef.current)
      : null;
    const initialTarget = initialControl ?? closeRef.current ?? dialogRef.current;
    if (initialTarget) {
      lastModalFocusRef.current = initialTarget;
      initialTarget.focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!sharedModalStack.isTopmost(modalId)) return;
      if (hasBlockingSubOverlay(document, overlayRef.current)) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      const active = document.activeElement as FocusableElementLike | null;
      if (isFocusInExternalModalPopup(active)) return;

      const candidates = getModalFocusableElements(dialogRef.current);
      const target = resolveModalTabTarget(candidates, active, event.shiftKey, dialogRef.current);
      if (target) {
        event.preventDefault();
        target.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      observer.disconnect();
      portalTarget.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
      sharedModalStack.unregister(modalId);
      syncModalInert(portalTarget, findTopOverlay(overlayRef.current));
      releaseScrollLock();
      const previous = previousFocusRef.current;
      if (previous?.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [modalId, portalTarget]);

  // Keep inert status updated whenever top-most modal changes between already-open stacked modals.
  useLayoutEffect(() => {
    if (!portalTarget) return;
    const order = sharedModalStack.getOrder();
    const topId = order[order.length - 1];
    const topOverlay = topId
      ? Array.from(portalTarget.children).find(
          (child): child is HTMLElement =>
            child instanceof HTMLElement &&
            child.classList.contains('taxpay-modal__overlay') &&
            child.getAttribute('data-modal-id') === topId
        ) ?? null
      : null;
    syncModalInert(portalTarget, topOverlay);
  }, [portalTarget, isTopmost, stackIndex]);

  useLayoutEffect(() => {
    if (!portalTarget || !animateSize) {
      setContentHeight(null);
      return;
    }
    const body = bodyRef.current;
    const header = headerRef.current;
    const footer = footerRef.current;
    const content = body?.firstElementChild as HTMLElement | null;
    if (!body || !header || !content) return;
    // Observe natural content height, not the scrollable body's constrained height.
    // This allows the modal to animate both expansion and contraction.
    const measure = () => {
      if (window.innerWidth <= 650) {
        setContentHeight(previous => (previous === null ? previous : null));
        return;
      }
      const styles = getComputedStyle(body);
      const padding = parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom);
      const available = Math.max(0, window.innerHeight - 32);
      const natural = Math.ceil(header.offsetHeight + (footer?.offsetHeight ?? 0) + content.scrollHeight + padding + 2);
      const next = Math.min(available, natural);
      setContentHeight(previous => previous === next ? previous : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    observer.observe(header);
    if (footer) observer.observe(footer);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [portalTarget, animateSize, motionKey]);

  const modalTree = portalTarget
    ? createPortal(
        <PaymentDraftExitContext.Provider value={registerDraftExit ?? null}>
          <TaxPayModalFooterTarget.Provider value={footerTarget}>
            <div
              ref={overlayRef}
              className="taxpay-modal__overlay public-service-overlay"
              data-modal-id={modalId}
              data-modal-topmost={isTopmost ? 'true' : 'false'}
              style={{ zIndex: computeOverlayZIndex(stackIndex) }}
              onMouseDown={event => {
                if (
                  event.target === event.currentTarget &&
                  sharedModalStack.isTopmost(modalId) &&
                  !hasBlockingSubOverlay(document, overlayRef.current)
                ) {
                  (backdropCloseRef.current ?? onCloseRef.current)();
                }
              }}
            >
              <div
                className={`relative taxpay-modal public-service-dialog ${className}`.trim()}
                role="dialog"
                aria-modal="true"
                aria-label={ariaLabel}
                aria-labelledby={ariaLabel ? undefined : titleId}
                tabIndex={-1}
                data-public-service={service}
                data-payment-stage={progress ? 'true' : undefined}
                data-size-motion={animateSize ? 'true' : undefined}
                style={animateSize && contentHeight !== null ? { height: contentHeight } : undefined}
                ref={dialogRef}
              >
                {(() => {
                  const bnShell = (portalTarget?.getAttribute('lang') ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'en')) === 'bn';
                  const resolvedBack = backLabel ?? (bnShell ? 'পূর্ববর্তী' : 'Back');
                  const resolvedClose = closeIconLabel ?? (bnShell ? 'বন্ধ করুন' : 'Close modal');
                  const resolvedStepLabel = progress?.label ?? (bnShell ? 'ধাপ' : 'Steps');
                  return (
                    <>
                      <header ref={headerRef} className="taxpay-modal__header public-service-dialog__header">
                        {onBack ? (
                          <button type="button" className="taxpay-modal__back" aria-label={resolvedBack} onClick={onBack}>
                            <ArrowLeft size={20} aria-hidden="true" />
                          </button>
                        ) : (
                          <span className="taxpay-modal__back-placeholder" aria-hidden="true" />
                        )}
                        {progress ? (
                          <div className="taxpay-modal__heading">
                            <h2 className="taxpay-modal__title" id={titleId}>{title}</h2>
                            <p
                              className={`taxpay-modal__step-count${progress.subtitle ? ' sr-only' : ''}`}
                              aria-hidden={Boolean(progress.subtitle)}
                            >
                              {progress.current}/{progress.total} {resolvedStepLabel}
                            </p>
                            {progress.subtitle && <p className="taxpay-modal__subtitle">{progress.subtitle}</p>}
                          </div>
                        ) : (
                          <h2 className="taxpay-modal__title" id={titleId}>{title}</h2>
                        )}
                        <button
                          ref={closeRef}
                          type="button"
                          className="taxpay-modal__close"
                          onClick={onClose}
                          aria-label={resolvedClose}
                        >
                          <X size={20} aria-hidden="true" />
                        </button>
                      </header>
                      {progress && (
                        <div
                          className="taxpay-modal__progress"
                          role="progressbar"
                          aria-label={progress.accessibilityLabel ?? (bnShell ? 'পেমেন্ট অগ্রগতি' : 'Payment progress')}
                          aria-valuemin={0}
                          aria-valuemax={progress.total}
                          aria-valuenow={progress.current}
                          aria-valuetext={progress.accessibilityValueText ?? (bnShell ? `ধাপ ${progress.current} / ${progress.total}` : `Step ${progress.current} of ${progress.total}`)}
                        >
                          <span
                            className="taxpay-modal__progress-fill"
                            style={{ width: `${Math.max(0, Math.min(100, (100 * progress.current) / Math.max(1, progress.total)))}%` }}
                          />
                        </div>
                      )}
                    </>
                  );
                })()}
                <div ref={bodyRef} className="taxpay-modal__body public-service-dialog__body">
                  {children}
                </div>
                {!hideFooter && footer != null && (
                  <footer ref={footerRef} className="taxpay-modal__footer">
                    {footer}
                    <div className="taxpay-modal__footer-actions" ref={setFooterTarget} />
                  </footer>
                )}
              </div>
            </div>
          </TaxPayModalFooterTarget.Provider>
        </PaymentDraftExitContext.Provider>,
        portalTarget
      )
    : null;

  return (
    <>
      <span ref={portalAnchorRef} hidden />
      {modalTree}
    </>
  );
}

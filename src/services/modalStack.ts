export interface ScrollLockDocumentLike {
  documentElement: {
    style: {
      overflow: string;
      overscrollBehavior: string;
    };
  };
  body: {
    style: {
      overflow: string;
      overscrollBehavior: string;
    };
  };
}

export interface InertElementLike {
  inert?: boolean;
  parentElement?: InertElementLike | null;
  getAttribute?: (name: string) => string | null;
  setAttribute?: (name: string, value: string) => void;
  removeAttribute?: (name: string) => void;
  classList?: {
    contains: (token: string) => boolean;
  };
  matches?: (selector: string) => boolean;
  querySelector?: (selector: string) => unknown;
  closest?: (selector: string) => unknown;
  children?: ArrayLike<InertElementLike>;
}

export interface FocusableElementLike {
  focus: (options?: { preventScroll?: boolean }) => void;
  getClientRects?: () => { length: number };
  closest?: (selector: string) => unknown;
  isConnected?: boolean;
}

export const BLOCKING_SUB_OVERLAY_SELECTOR =
  '.taxpayer-login-backdrop, .tax-service-auth-overlay, [data-testid="payment-draft-exit-overlay"], [data-testid="walkin-payment-exit-overlay"]';

export const EXTERNAL_MODAL_POPUP_SELECTOR =
  '[data-searchable-popup-id], .taxpayer-tin-lookup__suggestions';

export const MODAL_FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export interface ModalStackController {
  register: (id: string) => void;
  unregister: (id: string) => void;
  getOrder: () => string[];
  getIndex: (id: string) => number;
  isTopmost: (id: string) => boolean;
  subscribe: (listener: () => void) => () => void;
}

export function createModalStackController(): ModalStackController {
  let stack: string[] = [];
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const listener of listeners) listener();
  };

  return {
    register(id: string) {
      if (stack.includes(id)) return;
      stack = [...stack, id];
      notify();
    },
    unregister(id: string) {
      if (!stack.includes(id)) return;
      stack = stack.filter(entry => entry !== id);
      notify();
    },
    getOrder() {
      return stack.slice();
    },
    getIndex(id: string) {
      return stack.indexOf(id);
    },
    isTopmost(id: string) {
      return stack.length > 0 && stack[stack.length - 1] === id;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const sharedModalStack = createModalStackController();

export function computeOverlayZIndex(stackIndex: number, baseZIndex = 120, maxZIndex = 1100): number {
  if (stackIndex <= 0) return baseZIndex;
  return Math.min(maxZIndex, baseZIndex + stackIndex);
}

interface ScrollLockRecord {
  count: number;
  htmlOverflow: string;
  htmlOverscroll: string;
  bodyOverflow: string;
  bodyOverscroll: string;
}

const scrollLockRecords = new WeakMap<ScrollLockDocumentLike, ScrollLockRecord>();

export function acquireModalScrollLock(doc: ScrollLockDocumentLike): () => void {
  const existing = scrollLockRecords.get(doc);
  if (existing) {
    existing.count += 1;
  } else {
    scrollLockRecords.set(doc, {
      count: 1,
      htmlOverflow: doc.documentElement.style.overflow,
      htmlOverscroll: doc.documentElement.style.overscrollBehavior,
      bodyOverflow: doc.body.style.overflow,
      bodyOverscroll: doc.body.style.overscrollBehavior,
    });
    doc.documentElement.style.overflow = 'hidden';
    doc.documentElement.style.overscrollBehavior = 'contain';
    doc.body.style.overflow = 'hidden';
    doc.body.style.overscrollBehavior = 'contain';
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const record = scrollLockRecords.get(doc);
    if (!record) return;
    record.count -= 1;
    if (record.count <= 0) {
      doc.documentElement.style.overflow = record.htmlOverflow;
      doc.documentElement.style.overscrollBehavior = record.htmlOverscroll;
      doc.body.style.overflow = record.bodyOverflow;
      doc.body.style.overscrollBehavior = record.bodyOverscroll;
      scrollLockRecords.delete(doc);
    }
  };
}

interface SavedInertState {
  inert: boolean;
  ariaHidden: string | null;
}

const savedInertStates = new WeakMap<InertElementLike, SavedInertState>();
const trackedInertChildren = new WeakMap<object, Set<InertElementLike>>();

function rememberAndSetInert(container: object, element: InertElementLike, nextInert: boolean) {
  let tracked = trackedInertChildren.get(container);
  if (!tracked) {
    tracked = new Set<InertElementLike>();
    trackedInertChildren.set(container, tracked);
  }
  if (!savedInertStates.has(element)) {
    savedInertStates.set(element, {
      inert: Boolean(element.inert),
      ariaHidden: element.getAttribute ? element.getAttribute('aria-hidden') : null,
    });
  }
  tracked.add(element);
  const saved = savedInertStates.get(element)!;
  const effectiveInert = saved.inert ? true : nextInert;
  element.inert = effectiveInert;
  if (effectiveInert) {
    element.setAttribute?.('aria-hidden', 'true');
  } else if (saved.ariaHidden === null) {
    element.removeAttribute?.('aria-hidden');
  } else {
    element.setAttribute?.('aria-hidden', saved.ariaHidden);
  }
}

function restoreElementInert(element: InertElementLike) {
  const saved = savedInertStates.get(element);
  if (!saved) return;
  // Responsive chrome can change its own inert state while a modal is open.
  // Restore that current declaration, not the stale state captured at open.
  const ownInert = element.getAttribute?.('data-taxpay-own-inert');
  element.inert = ownInert === 'true' ? true : ownInert === 'false' ? false : saved.inert;
  if (saved.ariaHidden === null) {
    element.removeAttribute?.('aria-hidden');
  } else {
    element.setAttribute?.('aria-hidden', saved.ariaHidden);
  }
  savedInertStates.delete(element);
}

export function findBlockingSubOverlayIn<T extends InertElementLike>(
  root: InertElementLike | null
): T | null {
  if (!root) return null;
  if (root.matches?.(BLOCKING_SUB_OVERLAY_SELECTOR)) return root as T;
  const nested = root.querySelector?.(BLOCKING_SUB_OVERLAY_SELECTOR) as T | null | undefined;
  return nested ?? null;
}

export function findSiblingBlockingSubOverlay<T extends InertElementLike>(
  container: { children: ArrayLike<T> },
  topOverlay: InertElementLike | null
): T | null {
  for (const child of Array.from(container.children)) {
    if (child === topOverlay || child.classList?.contains('taxpay-modal__overlay')) continue;
    if (child.matches?.(BLOCKING_SUB_OVERLAY_SELECTOR)) return child;
    const nested = child.querySelector?.(BLOCKING_SUB_OVERLAY_SELECTOR) as T | null | undefined;
    if (nested) return nested;
  }
  return null;
}

export function findActiveBlockingSubOverlay<T extends InertElementLike>(
  container: { children: ArrayLike<T> },
  topOverlay: InertElementLike | null
): T | null {
  return findSiblingBlockingSubOverlay(container, topOverlay) ?? findBlockingSubOverlayIn<T>(topOverlay);
}

function findAncestorPath(
  root: InertElementLike,
  target: InertElementLike
): InertElementLike[] | null {
  if (root === target) return [root];

  if (target.parentElement) {
    const chain: InertElementLike[] = [target];
    let curr: InertElementLike | null | undefined = target.parentElement;
    while (curr) {
      chain.push(curr);
      if (curr === root) {
        return chain.reverse();
      }
      curr = curr.parentElement;
    }
  }

  const children = root.children ? Array.from(root.children) : [];
  for (const child of children) {
    const subPath = findAncestorPath(child, target);
    if (subPath) {
      return [root, ...subPath];
    }
  }

  if (root.querySelector?.(BLOCKING_SUB_OVERLAY_SELECTOR) === target) {
    return [root, target];
  }

  return null;
}

export function syncModalInert(
  container: { children: ArrayLike<InertElementLike> },
  topOverlay: InertElementLike | null
): void {
  const children = Array.from(container.children);
  const tracked = trackedInertChildren.get(container);

  if (!topOverlay) {
    if (tracked) {
      for (const element of tracked) restoreElementInert(element);
      tracked.clear();
    }
    for (const child of children) restoreElementInert(child);
    return;
  }

  const activeBlockingOverlay = findActiveBlockingSubOverlay(container, topOverlay);
  const activeTarget = activeBlockingOverlay ?? topOverlay;
  const containerAsElement = container as unknown as InertElementLike;
  const path = findAncestorPath(containerAsElement, activeTarget) ?? [containerAsElement, topOverlay];

  const activeSpine = new Set<InertElementLike>();
  const nextInertElements = new Set<InertElementLike>();

  for (let i = 0; i < path.length - 1; i += 1) {
    const parent = path[i];
    const activeBranch = path[i + 1];
    activeSpine.add(activeBranch);
    const siblings = parent.children ? Array.from(parent.children) : [];
    for (const sibling of siblings) {
      if (sibling !== activeBranch) {
        nextInertElements.add(sibling);
      }
    }
  }

  if (tracked) {
    for (const element of Array.from(tracked)) {
      if (!nextInertElements.has(element)) {
        restoreElementInert(element);
        tracked.delete(element);
      }
    }
  }

  for (const spineElement of activeSpine) {
    restoreElementInert(spineElement);
  }

  for (const element of nextInertElements) {
    rememberAndSetInert(container, element, true);
  }
}

export function hasBlockingSubOverlay(
  doc: { querySelector: (selector: string) => unknown },
  overlay: { querySelector: (selector: string) => unknown } | null
): boolean {
  if (doc.querySelector(BLOCKING_SUB_OVERLAY_SELECTOR)) return true;
  if (!overlay) return false;
  const nestedModal = overlay.querySelector('.taxpay-modal [role="alertdialog"], .taxpay-modal [aria-modal="true"]');
  return Boolean(nestedModal);
}

export function isFocusInExternalModalPopup(activeElement: FocusableElementLike | null): boolean {
  if (!activeElement?.closest) return false;
  return Boolean(activeElement.closest(EXTERNAL_MODAL_POPUP_SELECTOR));
}

export function getModalFocusableElements<T extends FocusableElementLike>(dialog: {
  querySelectorAll: (selector: string) => ArrayLike<T>;
}): T[] {
  return Array.from(dialog.querySelectorAll(MODAL_FOCUSABLE_SELECTOR)).filter(element => {
    if (element.getClientRects && element.getClientRects().length === 0) return false;
    if (element.closest?.('[inert], [hidden], [aria-hidden="true"]')) return false;
    return true;
  });
}

export function resolveModalTabTarget<T extends FocusableElementLike>(
  candidates: readonly T[],
  activeElement: T | null,
  shiftKey: boolean,
  dialogElement: T | null
): T | null {
  if (candidates.length === 0) return dialogElement;
  const first = candidates[0];
  const last = candidates[candidates.length - 1];
  const insideDialog = activeElement !== null && (activeElement === dialogElement || candidates.includes(activeElement));

  if (!insideDialog) {
    return shiftKey ? last : first;
  }
  if (activeElement === dialogElement) {
    return shiftKey ? last : first;
  }
  if (shiftKey && activeElement === first) {
    return last;
  }
  if (!shiftKey && activeElement === last) {
    return first;
  }
  return null;
}

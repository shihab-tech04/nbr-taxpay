import { useEffect, useLayoutEffect } from 'react';

export function usePassportPopover(
  passportSuggestionsFor: string | null,
  onSetPassportSuggestionsFor: (id: string | null) => void,
) {
  // The native manual popover is in the browser top layer, not the modal's
  // scroll layout. It remains a DOM child of the combobox for keyboard and
  // dialog focus semantics, but cannot contribute to content/scroll height.
  useLayoutEffect(() => {
    if (!passportSuggestionsFor) return;
    const field = document.getElementById('travel-passport-' + passportSuggestionsFor);
    const row = field?.closest<HTMLElement>('.travel-flow__passport-row');
    const popup = document.getElementById('travel-passport-suggestions-' + passportSuggestionsFor);
    if (!field || !row || !popup) return;
    const viewport = window.visualViewport;
    const position = () => {
      if (!row.isConnected || !popup.isConnected) return;
      const anchor = field.getBoundingClientRect();
      const rowBox = row.getBoundingClientRect();
      const leftEdge = (viewport?.offsetLeft ?? 0) + 8;
      const topEdge = (viewport?.offsetTop ?? 0) + 8;
      const rightEdge = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth) - 8;
      const bottomEdge = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 8;
      const below = Math.max(0, bottomEdge - anchor.bottom - 4);
      const above = Math.max(0, anchor.top - topEdge - 4);
      const max = window.innerWidth <= 560 ? 190 : 210;
      const placement = below >= Math.min(max, 100) || below >= above ? 'below' : 'above';
      const width = Math.min(rowBox.width, rightEdge - leftEdge);
      Object.assign(popup.style, {
        left: Math.max(leftEdge, Math.min(rowBox.left, rightEdge - width)) + 'px',
        width: width + 'px',
        maxHeight: Math.floor(Math.min(max, placement === 'below' ? below : above)) + 'px',
        top: placement === 'below' ? anchor.bottom + 4 + 'px' : 'auto',
        bottom: placement === 'above' ? window.innerHeight - anchor.top + 4 + 'px' : 'auto',
      });
      popup.dataset.placement = placement;
    };
    position();
    popup.setAttribute('popover', 'manual');
    popup.showPopover();
    const frame = requestAnimationFrame(position);
    const observer = new ResizeObserver(position);
    observer.observe(row);
    observer.observe(field);
    const dialog = row.closest<HTMLElement>('.taxpay-modal');
    if (dialog) observer.observe(dialog);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
      if (popup.matches(':popover-open')) popup.hidePopover();
    };
  }, [passportSuggestionsFor]);

  // Dismiss the existing on-focus ten-sample picker without changing focus
  // or rerendering the modal between pointerdown and click.
  useEffect(() => {
    if (!passportSuggestionsFor) return;
    const field = document.getElementById('travel-passport-' + passportSuggestionsFor);
    const options = document.getElementById('travel-passport-suggestions-' + passportSuggestionsFor);
    const isOutside = (node: EventTarget | null) =>
      node instanceof Node && !field?.contains(node) && !options?.contains(node);
    const onOutsideClick = (event: MouseEvent) => {
      if (isOutside(event.target)) onSetPassportSuggestionsFor(null);
    };
    const onFocusMoved = (event: FocusEvent) => {
      if (!isOutside(event.target)) return;
      requestAnimationFrame(() => {
        if (isOutside(document.activeElement)) onSetPassportSuggestionsFor(null);
      });
    };
    document.addEventListener('click', onOutsideClick);
    document.addEventListener('focusin', onFocusMoved);
    return () => {
      document.removeEventListener('click', onOutsideClick);
      document.removeEventListener('focusin', onFocusMoved);
    };
  }, [passportSuggestionsFor, onSetPassportSuggestionsFor]);
}

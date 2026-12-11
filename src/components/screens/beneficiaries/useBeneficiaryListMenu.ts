import { useEffect, useState, type RefObject } from 'react';

export interface ListMenuPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

export function useBeneficiaryListMenu(
  listMenuOpen: boolean,
  setListMenuOpen: (open: boolean) => void,
  listTriggerRef: RefObject<HTMLButtonElement | null>,
  listMenuRef: RefObject<HTMLDivElement | null>,
): ListMenuPosition | null {
  const [listMenuPosition, setListMenuPosition] = useState<ListMenuPosition | null>(null);

  useEffect(() => {
    if (!listMenuOpen) return;
    const reposition = () => {
      const rect = listTriggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const margin = 12;
      const width = Math.min(Math.max(rect.width, 220), Math.max(160, window.innerWidth - margin * 2));
      const dock = document.querySelector<HTMLElement>('.citizen-bottom-nav');
      const dockTop = dock && window.getComputedStyle(dock).display !== 'none' ? dock.getBoundingClientRect().top : window.innerHeight;
      const availableBottom = Math.max(margin + 80, Math.min(window.innerHeight - margin, dockTop - 8));
      const below = availableBottom - rect.bottom - 4;
      const above = rect.top - margin - 4;
      const openAbove = below < 180 && above > below;
      const maxHeight = Math.max(80, Math.min(300, openAbove ? above : below));
      const top = openAbove
        ? Math.max(margin, rect.top - maxHeight - 4)
        : Math.min(rect.bottom + 4, Math.max(margin, availableBottom - maxHeight));
      const left = Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin));
      setListMenuPosition({ top, left, width, maxHeight });
    };
    reposition();
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    const closeOutside = (event: PointerEvent) => {
      if (!listMenuRef.current?.contains(event.target as Node)) setListMenuOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setListMenuOpen(false);
        listTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeEscape);
    };
  }, [listMenuOpen, listMenuRef, listTriggerRef, setListMenuOpen]);

  return listMenuPosition;
}

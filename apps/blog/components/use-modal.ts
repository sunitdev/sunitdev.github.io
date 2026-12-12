'use client';

import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog behaviour: focus moves into the dialog (to `[data-autofocus]` when present),
 * Tab and Shift+Tab stay inside it, Escape closes it, the page behind stops scrolling, and
 * focus returns to whatever was focused before it opened.
 */
export function useModal(
  open: boolean,
  onClose: () => void,
  dialog: RefObject<HTMLElement | null>,
): void {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const node = dialog.current;
    if (!open || !node) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first =
      node.querySelector<HTMLElement>('[data-autofocus]') ?? node.querySelector(FOCUSABLE);
    (first ?? node).focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (item) => item.offsetParent !== null,
      );
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const [start, end] = [items[0], items[items.length - 1]];
      if (
        event.shiftKey &&
        (document.activeElement === start || !node.contains(document.activeElement))
      ) {
        event.preventDefault();
        end.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === end || !node.contains(document.activeElement))
      ) {
        event.preventDefault();
        start.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = overflow;
      // Return focus unless the dialog led somewhere else (a link focuses the new page).
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, dialog]);
}

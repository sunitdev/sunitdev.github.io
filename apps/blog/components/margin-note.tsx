'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

// An inline phrase that opens a small side note on hover, focus or tap.
export function MarginNote({ children, note }: { children: ReactNode; note: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <span className="margin-note" ref={root} data-open={open || undefined}>
      <button
        type="button"
        className="note-trigger"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        {children}
      </button>
      <span id={id} role="note" className="note-card">
        {note}
      </span>
    </span>
  );
}

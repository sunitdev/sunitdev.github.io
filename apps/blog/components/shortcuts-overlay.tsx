'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { useNavigate } from './page-transitions';
import { useModal } from './use-modal';

export const TOGGLE_SHORTCUTS = 'journal:toggle-shortcuts';

const shortcuts: { keys: string[]; label: string }[] = [
  { keys: ['⌘', 'K'], label: 'search notes, sections, and actions (Ctrl K elsewhere)' },
  { keys: ['?'], label: 'show / hide this list' },
  { keys: ['g', 'h'], label: 'go home' },
  { keys: ['g', 'b'], label: 'open the journal' },
  { keys: ['g', 'a'], label: 'jump to about' },
  { keys: ['/'], label: 'filter the journal (journal page)' },
  { keys: ['t'], label: 'toggle theme' },
  { keys: ['⇧', 'Enter'], label: 'run the code cell you are editing' },
];

export function toggleTheme() {
  document.querySelector<HTMLButtonElement>('button[data-theme-toggle]')?.click();
}

export function ShortcutsOverlay() {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useModal(open, () => setOpen(false), dialog);

  useEffect(() => {
    const isEditable = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.isContentEditable) return true;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select';
    };
    let prefix: 'g' | null = null;
    let prefixTimer: number | null = null;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (isEditable(e.target)) return;
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }
      if (e.key === 'g') {
        prefix = 'g';
        if (prefixTimer) window.clearTimeout(prefixTimer);
        prefixTimer = window.setTimeout(() => (prefix = null), 800);
        return;
      }
      if (prefix === 'g') {
        prefix = null;
        if (e.key === 'h') navigate('/');
        if (e.key === 'b') navigate('/blog/');
        if (e.key === 'a') {
          const about = document.getElementById('about');
          if (about) about.scrollIntoView({ behavior: 'smooth', block: 'start' });
          else navigate('/#about');
        }
        setOpen(false);
        return;
      }
      if (e.key === 't') toggleTheme();
    };
    const onToggle = () => setOpen((v) => !v);
    window.addEventListener('keydown', onKey);
    window.addEventListener(TOGGLE_SHORTCUTS, onToggle);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(TOGGLE_SHORTCUTS, onToggle);
      if (prefixTimer) window.clearTimeout(prefixTimer);
    };
  }, [navigate]);

  if (!open) return null;
  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-md"
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="bg-bg-elev w-[min(460px,90vw)] rounded-2xl border border-[color:var(--color-border)] p-7 shadow-[0_20px_60px_rgba(0,0,0,0.25)]"
      >
        <div className="mb-5 flex items-baseline justify-between">
          <h2 id="shortcuts-title" className="text-fg text-[15px] font-semibold">
            Shortcuts
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-fg-muted hover:text-fg text-[13px] transition-colors"
            aria-label="Close shortcuts"
          >
            Esc
          </button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-3 text-[15px]">
          {shortcuts.map((s) => (
            <Fragment key={s.label}>
              <dt className="flex items-center gap-1">
                {s.keys.map((k) => (
                  <kbd
                    key={k}
                    className="bg-bg-alt text-fg rounded-md border border-[color:var(--color-border)] px-1.5 py-0.5 text-[12px]"
                  >
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd className="text-fg-muted">{s.label}</dd>
            </Fragment>
          ))}
        </dl>
      </div>
    </div>
  );
}

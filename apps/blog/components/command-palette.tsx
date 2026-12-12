'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from './page-transitions';
import { TOGGLE_SHORTCUTS, toggleTheme } from './shortcuts-overlay';
import { useModal } from './use-modal';

export const OPEN_PALETTE = 'journal:open-palette';

export type PaletteEntry = {
  group: 'Pages' | 'Notes' | 'Sections';
  title: string;
  detail: string;
  href: string;
  keywords?: string;
};

type Item = { id: string; group: string; title: string; detail: string; text: string } & (
  | { href: string; run?: undefined }
  | { href?: undefined; run: () => void }
);

const GROUP_ORDER = ['Notes', 'Sections', 'Pages', 'Actions'];

function score(item: Item, words: string[]): number {
  if (!words.length) return GROUP_ORDER.indexOf(item.group);
  if (!words.every((word) => item.text.includes(word))) return -1;
  const title = item.title.toLowerCase();
  // Prefer title matches, then title prefixes, then the group order.
  return (
    (words.every((word) => title.includes(word)) ? 0 : 10) +
    (title.startsWith(words[0]) ? 0 : 5) +
    GROUP_ORDER.indexOf(item.group)
  );
}

export function CommandPalette({ entries }: { entries: PaletteEntry[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const navigate = useNavigate();
  const baseId = useId();
  useModal(open, () => setOpen(false), dialog);

  const items = useMemo<Item[]>(() => {
    const pages = entries.map((entry, index) => ({
      id: `${baseId}-entry-${index}`,
      group: entry.group,
      title: entry.title,
      detail: entry.detail,
      href: entry.href,
      text: [entry.title, entry.detail, entry.keywords ?? ''].join(' ').toLowerCase(),
    }));
    const actions: Item[] = [
      {
        id: `${baseId}-theme`,
        group: 'Actions',
        title: 'Toggle light / dark theme',
        detail: 'T',
        text: 'toggle theme dark light mode colour color',
        run: toggleTheme,
      },
      {
        id: `${baseId}-shortcuts`,
        group: 'Actions',
        title: 'Show keyboard shortcuts',
        detail: '?',
        text: 'keyboard shortcuts keys help',
        run: () => window.dispatchEvent(new Event(TOGGLE_SHORTCUTS)),
      },
    ];
    return [...pages, ...actions];
  }, [entries, baseId]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = items
    .map((item, index) => ({ item, index, rank: score(item, words) }))
    .filter(({ rank, item }) => rank >= 0 && (words.length > 0 || item.group !== 'Sections'))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, 40)
    .map(({ item }) => item);
  const current = results[Math.min(active, results.length - 1)];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_PALETTE, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_PALETTE, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) return;
    setQuery('');
    setActive(0);
  }, [open]);

  useEffect(() => {
    if (current) document.getElementById(current.id)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  function choose(item: Item | undefined) {
    if (!item) return;
    setOpen(false);
    // Let the dialog close (and return focus) before the page changes.
    const { href, run } = item;
    requestAnimationFrame(() => {
      if (run) run();
      else if (href) navigate(href);
    });
  }

  if (!open) return null;
  let lastGroup = '';
  return (
    <div className="palette-backdrop" onClick={() => setOpen(false)}>
      <div
        ref={dialog}
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search the site"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="palette-search">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
            <path
              d="m20 20-3.5-3.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <input
            data-autofocus
            role="combobox"
            aria-expanded="true"
            aria-controls={`${baseId}-list`}
            aria-activedescendant={current?.id}
            aria-autocomplete="list"
            aria-label="Search notes, sections, and actions"
            placeholder="Search notes, sections, and actions"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActive((value) => (results.length ? (value + 1) % results.length : 0));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActive((value) =>
                  results.length ? (value - 1 + results.length) % results.length : 0,
                );
              } else if (event.key === 'Enter') {
                event.preventDefault();
                choose(current);
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <ul ref={list} id={`${baseId}-list`} role="listbox" className="palette-list">
          {results.map((item) => {
            const heading = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <li key={item.id} role="presentation">
                {heading && (
                  <p className="palette-group eyebrow" aria-hidden="true">
                    {heading}
                  </p>
                )}
                <div
                  id={item.id}
                  role="option"
                  aria-selected={item === current}
                  className="palette-item"
                  onPointerMove={() => setActive(results.indexOf(item))}
                  onClick={() => choose(item)}
                >
                  <span className="palette-title">{item.title}</span>
                  <span className="palette-detail">{item.detail}</span>
                </div>
              </li>
            );
          })}
        </ul>
        {results.length === 0 && <p className="palette-empty">Nothing matches “{query}”.</p>}
        <p className="palette-hint eyebrow" aria-hidden="true">
          ↑ ↓ to move · Enter to open · Esc to close
        </p>
      </div>
    </div>
  );
}

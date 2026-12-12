'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

type Item = { key: string; topic: string; text: string };

// Topic chips and a live search over server-rendered journal rows. Press / to search.
export function JournalFilter({ items, rows }: { items: Item[]; rows: ReactNode[] }) {
  const [topic, setTopic] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const topics = useMemo(() => [...new Set(items.map((item) => item.topic))].sort(), [items]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      search.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.flatMap((item, index) =>
    (!topic || item.topic === topic) && words.every((word) => item.text.includes(word))
      ? [index]
      : [],
  );

  return (
    <>
      <div className="journal-filter" role="search">
        <div className="filter-chips" role="group" aria-label="Filter by topic">
          {[null, ...topics].map((value) => (
            <button
              key={value ?? 'all'}
              type="button"
              className="filter-chip"
              aria-pressed={topic === value}
              onClick={() => setTopic(value)}
            >
              {value ?? 'All'}
              <span className="filter-count">
                {value ? items.filter((item) => item.topic === value).length : items.length}
              </span>
            </button>
          ))}
        </div>
        <label className="filter-search">
          <span className="sr-only">Search the journal</span>
          <input
            ref={search}
            type="search"
            placeholder="Search the journal"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setQuery('');
                event.currentTarget.blur();
              }
            }}
          />
          <kbd aria-hidden="true">/</kbd>
        </label>
      </div>
      <p className="filter-summary eyebrow text-fg-muted" aria-live="polite">
        Showing {shown.length} of {items.length} {items.length === 1 ? 'note' : 'notes'}
      </p>
      {shown.map((index) => (
        <div key={items[index].key} className="filter-row">
          {rows[index]}
        </div>
      ))}
      {items.length > 0 && shown.length === 0 && (
        <p className="filter-empty">
          Nothing matches yet.{' '}
          <button
            type="button"
            className="journal-link"
            onClick={() => {
              setQuery('');
              setTopic(null);
            }}
          >
            Clear filters
          </button>
        </p>
      )}
    </>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { OPEN_PALETTE } from './command-palette';

export function SearchButton() {
  const [mac, setMac] = useState(true);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), []);
  return (
    <button
      type="button"
      className="search-button"
      aria-label="Search the site"
      aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
      onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE))}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none">
        <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
        <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span className="search-label">Search</span>
      <kbd aria-hidden="true">{mac ? '⌘K' : 'Ctrl K'}</kbd>
    </button>
  );
}

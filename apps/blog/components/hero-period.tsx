'use client';

import { dropIntoJournalArt } from './journal-art';

// The headline's blue period doubles as a small easter egg: click it to drop a dot into the art.
export function HeroPeriod() {
  return (
    <span className="period" title="Drop a thought into the drawing" onClick={dropIntoJournalArt}>
      .
    </span>
  );
}

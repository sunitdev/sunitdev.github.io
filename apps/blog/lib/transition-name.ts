import type { CSSProperties } from 'react';

/** Names an element, such as a post title, so it morphs into its match on the next page. */
export function transitionName(name: string): CSSProperties {
  return { ['--vt' as string]: `vt-${name}` };
}

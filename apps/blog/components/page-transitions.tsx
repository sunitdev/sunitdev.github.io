'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';

type Navigate = (href: string) => void;
const NavigateContext = createContext<Navigate>(() => {});

/** Client-side navigation that animates between pages where the browser supports it. */
export function useNavigate(): Navigate {
  return useContext(NavigateContext);
}

function samePage(url: URL): boolean {
  return url.pathname === window.location.pathname && url.search === window.location.search;
}

// Pages share a cross-fade; elements marked with the `vt` class and a `--vt` name (post
// titles) morph into their counterpart on the next page. Names are applied only while a
// page transition runs, so the theme toggle's own transition is unaffected.
export function PageTransitions({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const arrived = useRef<(() => void) | null>(null);

  useEffect(() => {
    arrived.current?.();
    arrived.current = null;
  }, [pathname]);

  const navigate = useCallback<Navigate>(
    (href) => {
      const url = new URL(href, window.location.href);
      if (
        samePage(url) ||
        !document.startViewTransition ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        router.push(href);
        return;
      }
      const root = document.documentElement;
      root.classList.add('page-transition');
      const transition = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            // Resolve once the new page has rendered, or give up waiting after a moment.
            const timer = window.setTimeout(resolve, 1500);
            arrived.current = () => {
              window.clearTimeout(timer);
              resolve();
            };
            router.push(href);
          }),
      );
      transition.finished.finally(() => root.classList.remove('page-transition'));
    },
    [router],
  );

  // Animate ordinary clicks on internal links. Running in the capture phase, before Next's
  // Link handler, lets the click be taken over; Link skips clicks already handled.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (
        !(link instanceof HTMLAnchorElement) ||
        (link.target && link.target !== '_self') ||
        link.hasAttribute('download') ||
        link.dataset.noTransition !== undefined
      ) {
        return;
      }
      const url = new URL(link.href);
      if (url.origin !== window.location.origin || samePage(url)) return;
      if (!document.startViewTransition) return;
      event.preventDefault();
      navigate(url.pathname + url.search + url.hash);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [navigate]);

  return <NavigateContext.Provider value={navigate}>{children}</NavigateContext.Provider>;
}

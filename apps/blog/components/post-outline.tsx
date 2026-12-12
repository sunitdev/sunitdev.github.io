'use client';

import { useEffect, useRef, useState } from 'react';
import type { OutlineHeading } from '@/lib/notebook-markdown';

// Reading progress bar plus a sticky, scroll-aware outline of the post's section headings.
export function PostOutline({ headings }: { headings: OutlineHeading[] }) {
  const [active, setActive] = useState(headings[0]?.id);
  const [nearFooter, setNearFooter] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const outline = useRef<HTMLElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const article = document.getElementById('main');
      if (!article || !bar.current) return;
      const { top, height } = article.getBoundingClientRect();
      const distance = height - window.innerHeight;
      const progress = distance > 0 ? Math.min(1, Math.max(0, -top / distance)) : 1;
      bar.current.style.transform = `scaleX(${progress})`;

      // The active section is the last heading that has scrolled past the upper third.
      const line = window.innerHeight / 3;
      let current = headings[0]?.id;
      for (const { id } of headings) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);

      // Step aside instead of overlapping the footer at the end of the post.
      const footer = document.querySelector('footer');
      const box = outline.current?.getBoundingClientRect();
      setNearFooter(!!footer && !!box && footer.getBoundingClientRect().top < box.bottom + 24);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [headings]);

  return (
    <>
      <div className="reading-progress" aria-hidden="true">
        <div ref={bar} />
      </div>
      {headings.length > 1 && (
        <nav
          ref={outline}
          className="post-outline"
          aria-label="On this page"
          data-hidden={nearFooter || undefined}
        >
          <p className="eyebrow">On this page</p>
          <ol>
            {headings.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`} aria-current={active === id ? 'location' : undefined}>
                  {title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </>
  );
}

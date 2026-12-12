/* eslint-disable @next/next/no-img-element */
'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

const SIZE = 480;
const INSIDE = '#0071e3';
const OUTSIDE = '#c85c31';
const IDLE_RATE = 5;
const FAST_RATE = 60;
const FADE_EVERY = 1500;

// The featured essay's idea, playing live: random points estimating π, with the Python on the back.
export function PiPreview({
  fallbackSrc,
  alt,
  caption,
  codeHtml,
  href,
}: {
  fallbackSrc: string;
  alt: string;
  caption: string;
  /** Server-highlighted Python that mirrors what the animation does. */
  codeHtml: string;
  href: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const counts = useRef({ n: 0, inside: 0 });
  const fast = useRef(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [visible, setVisible] = useState(false);
  const [stats, setStats] = useState({ n: 0, inside: 0 });

  const context = useCallback(() => canvas.current?.getContext('2d') ?? null, []);

  const frame = useCallback(() => {
    const ctx = context();
    if (!ctx) return;
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = '#fff';
    ctx.fillRect(40, 40, 400, 400);
    ctx.strokeStyle = '#9a9aa0';
    ctx.lineWidth = 1;
    ctx.strokeRect(40.5, 40.5, 399, 399);
    arc(ctx);
  }, [context]);

  const throwPoints = useCallback(
    (count: number) => {
      const ctx = context();
      if (!ctx) return;
      const state = counts.current;
      for (let k = 0; k < count; k++) {
        const x = Math.random();
        const y = Math.random();
        const hit = x * x + y * y <= 1;
        state.n += 1;
        if (hit) state.inside += 1;
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = hit ? INSIDE : OUTSIDE;
        ctx.beginPath();
        ctx.arc(40 + 400 * x, 440 - 400 * y, 2, 0, Math.PI * 2);
        ctx.fill();
        if (state.n % FADE_EVERY === 0) {
          // Fade older points so the picture stays readable as the sample grows.
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = '#fff';
          ctx.fillRect(41, 41, 398, 398);
          ctx.globalAlpha = 1;
          arc(ctx);
        }
      }
      ctx.globalAlpha = 1;
      setStats({ ...state });
    },
    [context],
  );

  const reset = useCallback(() => {
    counts.current = { n: 0, inside: 0 };
    frame();
    setStats({ n: 0, inside: 0 });
  }, [frame]);

  // Size the canvas for the screen once, then draw the empty board.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    element.width = SIZE * ratio;
    element.height = SIZE * ratio;
    element.getContext('2d')?.scale(ratio, ratio);
    frame();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPlaying(false);
      throwPoints(800);
    }
    setReady(true);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, [frame, throwPoints]);

  useEffect(() => {
    if (!ready || !playing || !visible || flipped) return;
    let id = 0;
    const loop = () => {
      throwPoints(fast.current ? FAST_RATE : IDLE_RATE);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [ready, playing, visible, flipped, throwPoints]);

  const estimate = stats.n ? (4 * stats.inside) / stats.n : null;

  return (
    <figure className="featured-plot pi-preview">
      <div className="flip-card" data-flipped={flipped || undefined}>
        <div className="flip-face flip-front" aria-hidden={flipped}>
          <img
            src={fallbackSrc}
            alt={alt}
            className="plot-image plot-surface"
            width={SIZE}
            height={SIZE}
            hidden={ready}
          />
          <canvas
            ref={canvas}
            className="plot-image pi-canvas"
            role="img"
            aria-label={`${alt}. Points are added live; hover or press to speed up.`}
            hidden={!ready}
            onPointerEnter={() => (fast.current = true)}
            onPointerLeave={() => (fast.current = false)}
            onPointerDown={() => {
              fast.current = true;
              setPlaying(true);
            }}
            onPointerUp={(event) => {
              if (event.pointerType !== 'mouse') fast.current = false;
            }}
          />
        </div>
        <div className="flip-face flip-back" aria-hidden={!flipped} inert={!flipped}>
          <p className="eyebrow">What the dots are doing</p>
          <pre className="code-source">
            {/* Markup comes only from the server highlighter, which escapes the source. */}
            <code className="language-python" dangerouslySetInnerHTML={{ __html: codeHtml }} />
          </pre>
          <Link href={href} className="journal-link">
            Run the real thing in the notebook <span className="link-arrow">→</span>
          </Link>
        </div>
      </div>
      <figcaption className="plot-caption pi-caption">
        <span className="pi-readout font-mono-tabular" aria-live="off">
          {estimate === null ? (
            caption
          ) : (
            <>
              n = {stats.n.toLocaleString('en-US')} · π ≈ {estimate.toFixed(5)} · error{' '}
              {Math.abs(estimate - Math.PI).toFixed(5)}
            </>
          )}
        </span>
        <span className="pi-controls">
          <button
            type="button"
            className="cell-action"
            disabled={!ready || flipped}
            onClick={() => setPlaying((value) => !value)}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="cell-action" disabled={!ready} onClick={reset}>
            Reset
          </button>
          <button
            type="button"
            className="cell-action"
            aria-pressed={flipped}
            onClick={() => setFlipped((value) => !value)}
          >
            {flipped ? 'Back to dots' : '</> Peek at the code'}
          </button>
        </span>
      </figcaption>
    </figure>
  );
}

function arc(ctx: CanvasRenderingContext2D) {
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#1d1d1f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(40, 440, 400, -Math.PI / 2, 0);
  ctx.stroke();
}

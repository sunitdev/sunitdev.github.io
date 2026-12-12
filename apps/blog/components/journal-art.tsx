'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';

const RINGS = 34;
const STEPS = 220;
const DROP_EVENT = 'journal-art:drop';
const MAX_DROPS = 40;

type Field = {
  phase: number;
  /** Smoothed pointer position in SVG units, and how strongly it bends the lines (0–1). */
  px: number;
  py: number;
  influence: number;
  splashes: { x: number; age: number }[];
};

const still: Field = { phase: 0, px: 0, py: 0, influence: 0, splashes: [] };

// A spiral (an idea forming) that unwinds into a wave (an idea in motion).
function contour(ring: number, field: Field): string {
  const radius = 18 + ring * 3.9;
  let d = '';
  for (let step = 0; step < STEPS; step++) {
    const t = step / (STEPS - 1);
    const turn = t * Math.PI * 2;
    const blend = Math.pow(t, 2.5);
    const waveX = 165 + 480 * t;
    let wave = 175 + Math.sin(t * 14 + ring * 0.075 + field.phase) * (45 + ring * 1.3);
    if (field.influence > 0) {
      const near = Math.exp(-(((waveX - field.px) / 90) ** 2)) * field.influence;
      wave += near * ((field.py - 175) * 0.35 + Math.sin(t * 30 + field.phase * 3) * 6);
    }
    for (const { x, age } of field.splashes) {
      const near = Math.exp(-(((waveX - x) / 70) ** 2));
      wave += near * Math.exp(-age * 2.2) * Math.sin(age * 11 - ring * 0.18) * 28;
    }
    const x = (1 - blend) * (165 + radius * Math.cos(turn)) + blend * waveX;
    const y = (1 - blend) * (175 + radius * Math.sin(turn)) + blend * wave;
    d += `${step === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)} `;
  }
  return d.trimEnd();
}

const dotSeeds = Array.from({ length: 210 }, (_, i) => {
  const x = 200 + ((i * 167 + 71) % 440);
  const y = 70 + ((i * 83 + 29) % 205);
  const envelope = 25 + 85 * Math.sin(((x - 200) / 440) * Math.PI);
  return Math.abs(y - 175) < envelope ? { i, x, y } : null;
}).filter((dot) => dot !== null);

function randomDrop() {
  const x = 230 + Math.random() * 380;
  const envelope = 25 + 85 * Math.sin(((x - 200) / 440) * Math.PI);
  return { x, y: 175 + (Math.random() * 2 - 1) * envelope * 0.9 };
}

/** Lets other parts of the page (the headline's period) drop a dot into the drawing. */
export function dropIntoJournalArt() {
  window.dispatchEvent(new Event(DROP_EVENT));
}

export function JournalArt() {
  const svg = useRef<SVGSVGElement>(null);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const field = useRef<Field>({ ...still, splashes: [] });
  const target = useRef({ x: 0, y: 0, active: false });
  const kick = useRef<() => void>(() => {});
  const [drops, setDrops] = useState<{ id: number; x: number; y: number }[]>([]);

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let last = 0;
    let visible = true;

    const draw = () => {
      const state = field.current;
      for (let ring = 0; ring < RINGS; ring++) {
        paths.current[ring]?.setAttribute('d', contour(ring, state));
      }
      dotSeeds.forEach(({ x, y }, index) => {
        const dot = dots.current[index];
        if (!dot) return;
        let dx = 0;
        let dy = 0;
        if (state.influence > 0) {
          const ox = x - state.px;
          const oy = y - state.py;
          const distance = Math.hypot(ox, oy) || 1;
          const push = state.influence * 22 * Math.exp(-(distance ** 2) / 3000);
          dx = (ox / distance) * push;
          dy = (oy / distance) * push;
        }
        const drift = Math.sin(state.phase + index) * 1.5;
        dot.setAttribute('cx', (x + dx + drift).toFixed(2));
        dot.setAttribute('cy', (y + dy).toFixed(2));
      });
    };

    const tick = (now: number) => {
      frame = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      const state = field.current;
      state.phase += dt * 0.35;
      const goal = target.current.active ? 1 : 0;
      state.influence += (goal - state.influence) * Math.min(1, dt * 4);
      if (target.current.active) {
        state.px += (target.current.x - state.px) * Math.min(1, dt * 6);
        state.py += (target.current.y - state.py) * Math.min(1, dt * 6);
      }
      state.splashes = state.splashes
        .map((splash) => ({ ...splash, age: splash.age + dt }))
        .filter((splash) => splash.age < 2.5);
      draw();
      if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (reduced || frame || !visible || document.hidden) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    };
    kick.current = start;

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    observer.observe(element);
    const onVisibility = () => start();
    document.addEventListener('visibilitychange', onVisibility);

    // Follow the pointer anywhere over the hero, not only over the drawing itself.
    const hero = element.closest('section') ?? element;
    const toSvg = (event: PointerEvent) => {
      const matrix = element.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      if (!target.current.active) {
        field.current.px = point.x;
        field.current.py = point.y;
      }
      target.current = { x: point.x, y: point.y, active: event.pointerType === 'mouse' };
    };
    const onLeave = () => {
      target.current.active = false;
    };
    hero.addEventListener('pointermove', toSvg as EventListener);
    hero.addEventListener('pointerleave', onLeave);

    const onDrop = () => {
      const { x, y } = randomDrop();
      addDrop(x, y);
    };
    window.addEventListener(DROP_EVENT, onDrop);
    start();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      hero.removeEventListener('pointermove', toSvg as EventListener);
      hero.removeEventListener('pointerleave', onLeave);
      window.removeEventListener(DROP_EVENT, onDrop);
    };
  }, []);

  function addDrop(x: number, y: number) {
    setDrops((previous) => [
      ...previous.slice(-(MAX_DROPS - 1)),
      { id: Date.now() + Math.random(), x, y },
    ]);
    field.current.splashes.push({ x, age: 0 });
    kick.current();
  }

  function onClick(event: MouseEvent<SVGSVGElement>) {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    addDrop(point.x, point.y);
  }

  return (
    <svg
      ref={svg}
      viewBox="0 0 680 350"
      fill="none"
      aria-hidden="true"
      focusable="false"
      onClick={onClick}
    >
      <g stroke="currentColor" strokeWidth=".75">
        {Array.from({ length: RINGS }, (_, ring) => (
          <path
            key={ring}
            ref={(node) => {
              paths.current[ring] = node;
            }}
            className="art-contour"
            pathLength={1}
            style={{ animationDelay: `${ring * 28}ms` }}
            d={contour(ring, still)}
            opacity={0.35 + ring / 100}
          />
        ))}
      </g>
      <g fill="currentColor">
        {dotSeeds.map(({ i, x, y }, index) => (
          <circle
            key={i}
            ref={(node) => {
              dots.current[index] = node;
            }}
            className="art-dot"
            cx={x}
            cy={y}
            r={i % 4 === 0 ? 1.15 : 0.7}
            opacity={0.45}
          />
        ))}
      </g>
      <g fill="currentColor">
        {drops.map(({ id, x, y }) => (
          <g key={id} className="art-drop" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <circle className="art-drop-ripple" r="14" fill="none" stroke="currentColor" />
            <circle className="art-drop-dot" r="2.4" />
          </g>
        ))}
      </g>
    </svg>
  );
}

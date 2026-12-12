/* eslint-disable @next/next/no-img-element */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  cellText,
  outputText,
  savedOutputImage,
  type NotebookCell,
  type WidgetState,
} from '@/lib/notebook-format';
import { WidgetOutput } from './widget-output';
import { CodeEditor } from './code-editor';
import { PostOutline, type OutlineHeading } from './post-outline';
import {
  appendOutput,
  buildRunRequest,
  type CellRun,
  type RunnerEvent,
  type WidgetRequest,
} from '@/lib/notebook-runner';

type Tone = 'idle' | 'busy' | 'ok' | 'error';

function headingId(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '') || 'section'
  );
}

function markdownBlocks(cell: NotebookCell): { heading?: OutlineHeading; text: string }[] {
  return cellText(cell.source)
    .split(/\n\s*\n/)
    .map((text) =>
      text.startsWith('## ')
        ? { heading: { id: headingId(text.slice(3).trim()), title: text.slice(3).trim() }, text }
        : { text },
    );
}

function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(2)} s`;
}

export function Notebook({
  header,
  cells,
  highlightedSources,
  figureAlt,
  savedWidgetState,
}: {
  header: ReactNode;
  cells: NotebookCell[];
  highlightedSources?: Record<number, string>;
  figureAlt?: string;
  savedWidgetState?: WidgetState;
}) {
  const [interactive, setInteractive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [runTrigger, setRunTrigger] = useState<number | 'all' | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('Saved results. Edit any code cell, then run it.');
  const [tone, setTone] = useState<Tone>('idle');
  const [sources, setSources] = useState<Record<number, string>>({});
  const [hideCode, setHideCode] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [dockVisible, setDockVisible] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const notebookRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef<Record<number, number>>({});
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [runs, setRuns] = useState<Record<number, CellRun>>({});
  const [widgetState, setWidgetState] = useState<WidgetState | undefined>(savedWidgetState);
  const [widgetsLive, setWidgetsLive] = useState(false);
  const [session, setSession] = useState(0);
  const widgetQueueRef = useRef<Promise<void>>(Promise.resolve());
  const widgetCompletionRef = useRef<{
    resolve: () => void;
    reject: (error: Error) => void;
  } | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const busyRef = useRef(false);
  const requestRef = useRef(0);
  const loadingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearLoadingTimer = useCallback(() => {
    if (loadingTimer.current !== null) clearTimeout(loadingTimer.current);
    loadingTimer.current = null;
  }, []);

  const disposeWorker = useCallback(
    (message: string) => {
      workerRef.current?.terminate();
      workerRef.current = null;
      widgetCompletionRef.current?.reject(new Error(message));
      widgetCompletionRef.current = null;
      clearLoadingTimer();
    },
    [clearLoadingTimer],
  );

  useEffect(() => {
    setInteractive(true);
    return () => {
      disposeWorker('Notebook closed.');
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
    };
  }, [disposeWorker]);

  // Show the floating run dock once the header toolbar has scrolled out of view.
  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) =>
      setDockVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  // Reveal sections as they scroll in. Sections already on screen are never hidden.
  useEffect(() => {
    const root = notebookRef.current;
    if (
      !root ||
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    for (const section of Array.from(root.children)) {
      if (section.getBoundingClientRect().top < window.innerHeight) {
        section.classList.add('is-visible');
      } else {
        observer.observe(section);
      }
    }
    root.dataset.reveal = '';
    return () => observer.disconnect();
  }, []);

  const headings = useMemo(
    () =>
      cells.flatMap((cell) =>
        cell.cell_type === 'markdown'
          ? markdownBlocks(cell).flatMap(({ heading }) => (heading ? [heading] : []))
          : [],
      ),
    [cells],
  );
  const codeIndexes = useMemo(
    () => cells.flatMap((cell, index) => (cell.cell_type === 'code' ? [index] : [])),
    [cells],
  );

  function source(index: number): string {
    return sources[index] ?? cellText(cells[index].source);
  }

  function edit(index: number, value: string) {
    setSources((previous) => {
      const next = { ...previous };
      if (value === cellText(cells[index].source)) delete next[index];
      else next[index] = value;
      return next;
    });
  }

  async function copy(index: number) {
    try {
      await navigator.clipboard.writeText(source(index));
      setCopied(index);
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(null), 1600);
    } catch {
      setStatus('Copying was blocked by the browser. Select the code and copy it instead.');
    }
  }

  function finish(message: string, nextTone: Tone = 'ok') {
    clearLoadingTimer();
    busyRef.current = false;
    setBusy(false);
    setRunTrigger(null);
    setLoading(false);
    setStatus(message);
    setTone(nextTone);
    widgetCompletionRef.current?.resolve();
    widgetCompletionRef.current = null;
  }

  function fail(message: string) {
    setWidgetsLive(false);
    disposeWorker(message);
    setRuns((previous) =>
      Object.fromEntries(
        Object.entries(previous).map(([index, run]) => [
          index,
          { ...run, status: run.status === 'running' ? 'error' : 'previous' },
        ]),
      ),
    );
    finish(message, 'error');
  }

  function run(index?: number) {
    // Lock synchronously, including clicks before React updates disabled buttons.
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setRunTrigger(index ?? 'all');
    setLoading(true);
    setTone('busy');
    setStatus('Loading Python… The first run downloads the browser runtime.');
    const id = ++requestRef.current;
    const reset = index === undefined;
    if (reset) {
      setWidgetsLive(false);
      setWidgetState(undefined);
      setSession((previous) => previous + 1);
      setRuns((previous) =>
        Object.fromEntries(
          Object.entries(previous).map(([key, value]) => [key, { ...value, status: 'previous' }]),
        ),
      );
    }

    try {
      if (!workerRef.current) {
        const worker = new Worker('/notebook-worker.mjs', { type: 'module' });
        workerRef.current = worker;
        worker.onerror = (event) => {
          event.preventDefault();
          if (workerRef.current === worker) {
            fail('Python could not start. Check your connection and click Run to retry.');
          }
        };
        worker.onmessageerror = () => {
          if (workerRef.current === worker) fail('Python stopped responding. Click Run to retry.');
        };
        worker.onmessage = ({ data: event }: MessageEvent<RunnerEvent>) => {
          if (workerRef.current !== worker || event.id !== requestRef.current || !busyRef.current)
            return;
          switch (event.type) {
            case 'loading':
              setStatus('Loading Python… The first run downloads the browser runtime.');
              break;
            case 'cell-start':
              clearLoadingTimer();
              setLoading(false);
              startedAt.current[event.index] = performance.now();
              setStatus(
                `Running code cell ${cells.slice(0, event.index + 1).filter((cell) => cell.cell_type === 'code').length}…`,
              );
              setRuns((previous) => ({
                ...previous,
                [event.index]: {
                  status: 'running',
                  executionCount: event.executionCount,
                  outputs: [],
                },
              }));
              break;
            case 'clear-output':
              setRuns((previous) =>
                previous[event.index]
                  ? { ...previous, [event.index]: { ...previous[event.index], outputs: [] } }
                  : previous,
              );
              break;
            case 'output':
              setRuns((previous) => {
                const current = previous[event.index];
                if (!current) return previous;
                return {
                  ...previous,
                  [event.index]: {
                    ...current,
                    outputs: appendOutput(current.outputs, event.output),
                  },
                };
              });
              break;
            case 'cell-end':
              setRuns((previous) => ({
                ...previous,
                [event.index]: {
                  ...previous[event.index],
                  status: event.success ? 'completed' : 'error',
                  durationMs:
                    startedAt.current[event.index] === undefined
                      ? undefined
                      : performance.now() - startedAt.current[event.index],
                },
              }));
              break;
            case 'widgets':
              setWidgetState(event.state);
              setWidgetsLive(true);
              break;
            case 'done':
              finish(
                event.success
                  ? 'Execution completed.'
                  : 'Execution stopped on a Python error. Use Run all to reconnect widgets or restore variables.',
                event.success ? 'ok' : 'error',
              );
              break;
            case 'error':
              fail(
                `Python could not load: ${event.message}. Check your connection and click Run to retry.`,
              );
              break;
          }
        };
      }
      const request = buildRunRequest(id, cells, index, sources);
      loadingTimer.current = setTimeout(() => {
        fail('Loading Python timed out. Check your connection and click Run to retry.');
      }, 90_000);
      workerRef.current.postMessage(request);
    } catch {
      fail('Python is unavailable in this browser. Try a current browser.');
    }
  }

  function sendWidget(
    modelId: string,
    data: Record<string, unknown>,
    buffers: number[][],
  ): Promise<void> {
    const operation = widgetQueueRef.current
      .catch(() => {})
      .then(
        () =>
          new Promise<void>((resolve, reject) => {
            if (!workerRef.current || busyRef.current) {
              reject(new Error('Python session is unavailable. Use Run all to reconnect widgets.'));
              return;
            }
            widgetCompletionRef.current = { resolve, reject };
            busyRef.current = true;
            setBusy(true);
            setTone('busy');
            setStatus('Updating notebook widgets…');
            const request: WidgetRequest = {
              type: 'widget',
              id: ++requestRef.current,
              modelId,
              data,
              buffers,
            };
            workerRef.current.postMessage(request);
          }),
      );
    widgetQueueRef.current = operation;
    return operation;
  }

  function stop() {
    setWidgetsLive(false);
    disposeWorker('Python stopped. Use Run all to reconnect widgets.');
    setRuns((previous) =>
      Object.fromEntries(
        Object.entries(previous).map(([index, value]) => [
          index,
          { ...value, status: value.status === 'running' ? 'stopped' : 'previous' },
        ]),
      ),
    );
    finish('Stopped. Python variables were cleared; use Run all to start again.', 'idle');
  }

  const runningIndex = codeIndexes.find((index) => runs[index]?.status === 'running');
  const completedCount = codeIndexes.filter((index) => runs[index]?.status === 'completed').length;
  const progress =
    busy && runTrigger === 'all' && codeIndexes.length ? completedCount / codeIndexes.length : null;
  const editedCount = Object.keys(sources).length;
  const runAllLabel =
    busy && runTrigger === 'all' ? (loading ? 'Loading…' : 'Running…') : 'Run all';

  function runAllButton(extraClass = '') {
    return (
      <button
        type="button"
        className={`notebook-button notebook-button-primary ${extraClass}`}
        aria-label="Run all"
        title="Run every code cell in order with fresh Python variables"
        aria-busy={busy && runTrigger === 'all'}
        disabled={!interactive || busy || !codeIndexes.length}
        onClick={() => run()}
      >
        {busy && runTrigger === 'all' && <span className="notebook-spinner" aria-hidden="true" />}
        {runAllLabel}
      </button>
    );
  }

  return (
    <>
      <PostOutline headings={headings} />
      <header className="post-header">
        {header}
        <div className="notebook-toolbar" ref={toolbarRef}>
          <div className="notebook-buttons">
            {runAllButton()}
            {busy && (
              <button type="button" className="notebook-button" onClick={stop}>
                Stop
              </button>
            )}
            <button
              type="button"
              className="notebook-button"
              aria-pressed={hideCode}
              title="Hide code and read only the prose and results"
              onClick={() => setHideCode((value) => !value)}
            >
              {hideCode ? 'Show code' : 'Hide code'}
            </button>
            {editedCount > 0 && (
              <button
                type="button"
                className="notebook-button"
                title="Put every edited cell back to the published code"
                onClick={() => setSources({})}
              >
                Reset {editedCount} edit{editedCount === 1 ? '' : 's'}
              </button>
            )}
          </div>
          <p className="notebook-status" role="status" aria-live="polite" data-tone={tone}>
            <span className="status-dot" aria-hidden="true" />
            {status}
          </p>
          {progress !== null && (
            <div className="run-progress" aria-hidden="true">
              <div style={{ transform: `scaleX(${Math.max(progress, 0.03)})` }} />
            </div>
          )}
        </div>
        <noscript>
          <p className="notebook-status">Enable JavaScript to run Python here.</p>
        </noscript>
      </header>
      <div ref={notebookRef} className={hideCode ? 'notebook hide-code' : 'notebook'}>
        {cells.map((cell, index) => {
          const current = runs[index];
          const cellBusy =
            busy && (current?.status === 'running' || (loading && runTrigger === index));
          const outputs = current?.outputs ?? cell.outputs ?? [];
          const ordinal = codeIndexes.indexOf(index) + 1;
          const edited = sources[index] !== undefined;
          const state = current?.status ?? 'saved';
          return (
            <section key={index} id={cell.cell_type === 'code' ? `cell-${ordinal}` : undefined}>
              {cell.cell_type === 'markdown' ? (
                <div className="markdown-cell">
                  {markdownBlocks(cell).map(({ heading, text }, part) =>
                    heading ? (
                      <h2 key={part} id={heading.id}>
                        {heading.title}
                        <a
                          href={`#${heading.id}`}
                          className="heading-anchor"
                          aria-label={`Link to ${heading.title}`}
                        >
                          #
                        </a>
                      </h2>
                    ) : (
                      <p key={part}>{text}</p>
                    ),
                  )}
                </div>
              ) : cell.cell_type === 'code' ? (
                <div
                  className="code-cell"
                  data-state={state}
                  aria-busy={current?.status === 'running'}
                >
                  <div className="cell-label">
                    <span className="cell-meta">
                      <span className="cell-dot" aria-hidden="true" />
                      <span>
                        PYTHON / {current ? 'Live' : 'Saved'} In [
                        {current?.executionCount ?? cell.execution_count ?? ' '}]
                        {current &&
                          ` / ${current.status === 'previous' ? 'previous session' : current.status}`}
                        {current?.durationMs !== undefined &&
                          current.status !== 'previous' &&
                          ` / ${formatDuration(current.durationMs)}`}
                      </span>
                      {edited && <span className="cell-badge">Edited</span>}
                    </span>
                    <span className="cell-actions">
                      {edited && (
                        <button
                          type="button"
                          className="cell-action"
                          title="Put this cell back to the published code"
                          onClick={() => edit(index, cellText(cell.source))}
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        className="cell-action"
                        aria-label={`Copy code cell ${ordinal}`}
                        disabled={!interactive}
                        onClick={() => void copy(index)}
                      >
                        {copied === index ? 'Copied ✓' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        className="notebook-button cell-run"
                        disabled={!interactive || busy}
                        aria-label={`Run code cell ${ordinal}`}
                        title="Run this cell using the current Python variables (Shift+Enter while editing)"
                        aria-busy={cellBusy}
                        onClick={() => run(index)}
                      >
                        {cellBusy && <span className="notebook-spinner" aria-hidden="true" />}
                        {cellBusy ? (loading ? 'Loading…' : 'Running…') : '▶ Run'}
                      </button>
                    </span>
                  </div>
                  <CodeEditor
                    value={source(index)}
                    savedHtml={edited ? undefined : highlightedSources?.[index]}
                    label={`Python code cell ${ordinal}. Shift+Enter runs it.`}
                    onChange={(value) => edit(index, value)}
                    onRun={() => run(index)}
                  />
                  {outputs.map((output, outputIndex) => {
                    const image = savedOutputImage(output);
                    const widget = output.data?.['application/vnd.jupyter.widget-view+json'];
                    return (
                      <div
                        // A new execution remounts outputs so they animate in.
                        key={`${current?.executionCount ?? 'saved'}-${outputIndex}`}
                        className={[
                          'cell-output',
                          output.output_type === 'error' || output.name === 'stderr'
                            ? 'cell-error'
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {widget ? (
                          <WidgetOutput
                            key={`${session}-${widget.model_id}`}
                            modelId={widget.model_id}
                            state={
                              widgetState?.state[widget.model_id] ? widgetState : savedWidgetState
                            }
                            live={widgetsLive && !!widgetState?.state[widget.model_id]}
                            busy={busy}
                            onSend={sendWidget}
                          />
                        ) : image ? (
                          <img
                            src={image}
                            alt={figureAlt ?? 'Figure generated by this Python cell'}
                          />
                        ) : (
                          <pre>
                            <code>{outputText(output)}</code>
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <pre className="code-source">{cellText(cell.source)}</pre>
              )}
            </section>
          );
        })}
      </div>
      <div className="run-dock" data-visible={dockVisible || undefined} inert={!dockVisible}>
        {runAllButton('run-dock-button')}
        {busy && (
          <button type="button" className="notebook-button" onClick={stop}>
            Stop
          </button>
        )}
        {runningIndex !== undefined ? (
          <a
            className="run-dock-status"
            data-tone={tone}
            href={`#cell-${codeIndexes.indexOf(runningIndex) + 1}`}
          >
            <span className="status-dot" aria-hidden="true" />
            Running cell {codeIndexes.indexOf(runningIndex) + 1} of {codeIndexes.length} ↓
          </a>
        ) : (
          <span className="run-dock-status" data-tone={tone}>
            <span className="status-dot" aria-hidden="true" />
            {tone === 'busy'
              ? status
              : tone === 'error'
                ? 'Stopped on an error'
                : tone === 'ok'
                  ? 'All set'
                  : 'Saved results'}
          </span>
        )}
        {progress !== null && (
          <div className="run-progress" aria-hidden="true">
            <div style={{ transform: `scaleX(${Math.max(progress, 0.03)})` }} />
          </div>
        )}
      </div>
    </>
  );
}

'use client';

import { useMemo, useRef, type KeyboardEvent } from 'react';
import { highlightPython } from '@/lib/notebook-highlight';

const INDENT = '    ';

// A highlighted <pre> with a transparent textarea stacked on top: the reader types into the
// textarea and sees the highlighted copy underneath. Both layers share font, padding and wrapping.
export function CodeEditor({
  value,
  savedHtml,
  label,
  disabled,
  onChange,
  onRun,
}: {
  value: string;
  /** Server-highlighted markup for the saved source, reused until the reader edits it. */
  savedHtml?: string;
  label: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onRun: () => void;
}) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const html = useMemo(() => savedHtml ?? highlightPython(value), [savedHtml, value]);

  function replaceSelection(start: number, end: number, text: string, caret: number) {
    const next = value.slice(0, start) + text + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => textarea.current?.setSelectionRange(caret, caret));
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const target = event.currentTarget;
    const { selectionStart: start, selectionEnd: end } = target;
    if (event.key === 'Enter' && (event.shiftKey || event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      onRun();
      return;
    }
    if (event.key === 'Escape') {
      target.blur();
      return;
    }
    if (event.key === 'Tab' && !event.shiftKey && start === end) {
      event.preventDefault();
      replaceSelection(start, end, INDENT, start + INDENT.length);
      return;
    }
    if (event.key === 'Enter' && start === end) {
      // Keep the current indentation, and indent once more after a trailing colon.
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const line = value.slice(lineStart, start);
      const indent = line.match(/^[ \t]*/)![0] + (/:\s*$/.test(line) ? INDENT : '');
      if (!indent) return;
      event.preventDefault();
      replaceSelection(start, end, `\n${indent}`, start + indent.length + 1);
    }
  }

  return (
    <div className="code-editor">
      <pre className="code-source" aria-hidden="true">
        {/* Markup comes only from the highlighter, which escapes the source. */}
        <code className="language-python" dangerouslySetInnerHTML={{ __html: html }} />
        {/* A trailing newline in a textarea needs a visible line in the mirror. */}
        {value.endsWith('\n') ? ' ' : null}
      </pre>
      <textarea
        ref={textarea}
        className="code-input"
        value={value}
        aria-label={label}
        disabled={disabled}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        rows={1}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

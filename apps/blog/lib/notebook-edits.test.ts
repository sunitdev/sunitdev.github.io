import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeShareFragment,
  encodeShareFragment,
  restoreEdits,
  serializeEdits,
} from './notebook-edits';
import { parseNotebook, type NotebookCell } from './notebook-format';

const cells: NotebookCell[] = [
  { cell_type: 'markdown', source: '## Intro', metadata: {} },
  { cell_type: 'code', source: 'x = 1\n', metadata: {}, outputs: [], execution_count: null },
  { cell_type: 'code', source: ['y = ', '2\n'], metadata: {}, outputs: [], execution_count: null },
];

test('saved edits round-trip and are dropped when the published cell changes', () => {
  const saved = JSON.parse(serializeEdits(cells, { 1: 'x = 10\n', 2: 'y = 20\n' }));
  assert.deepEqual(restoreEdits(cells, saved), { 1: 'x = 10\n', 2: 'y = 20\n' });
  const republished = cells.map((cell, index) =>
    index === 1 ? { ...cell, source: 'x = 3\n' } : cell,
  );
  assert.deepEqual(restoreEdits(republished, saved), { 2: 'y = 20\n' });
});

test('restoring ignores markdown cells, unchanged code, and malformed entries', () => {
  assert.deepEqual(restoreEdits(cells, null), {});
  assert.deepEqual(restoreEdits(cells, { v: 2, e: [] }), {});
  const saved = JSON.parse(serializeEdits(cells, { 1: 'x = 1\n' }));
  assert.deepEqual(restoreEdits(cells, saved), {});
  assert.deepEqual(
    restoreEdits(cells, { v: 1, e: [[0, 'whatever', 'z'], [1, 'bad', 'x = 2'], 'junk'] }),
    {},
  );
});

test('share fragments round-trip and reject tampered or foreign data', async () => {
  const fragment = await encodeShareFragment(cells, { 2: 'y = "shared"\n' });
  assert.match(fragment, /^[zj]\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeShareFragment(cells, fragment), { 2: 'y = "shared"\n' });
  assert.deepEqual(await decodeShareFragment(cells, 'z.not-deflate'), {});
  assert.deepEqual(await decodeShareFragment(cells, 'q.abc'), {});
  assert.deepEqual(await decodeShareFragment(cells, ''), {});
});

test('cell alt text must be a string when present', () => {
  const notebook = (metadata: Record<string, unknown>) =>
    JSON.stringify({
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {},
      cells: [{ cell_type: 'code', source: '', metadata, outputs: [], execution_count: null }],
    });
  assert.doesNotThrow(() => parseNotebook(notebook({ journal: { alt: 'A plot' } }), 'ok'));
  assert.throws(
    () => parseNotebook(notebook({ journal: { alt: 3 } }), 'bad'),
    /invalid journal metadata/,
  );
});

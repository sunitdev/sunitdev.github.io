import {
  cellText,
  type NotebookCell,
  type NotebookOutput,
  type WidgetState,
} from './notebook-format';

export type RunRequest = {
  type: 'run';
  id: number;
  reset: boolean;
  cells: { index: number; source: string }[];
};

// `sources` holds reader edits by cell index; unedited cells run their saved source.
export function buildRunRequest(
  id: number,
  cells: NotebookCell[],
  index?: number,
  sources: Record<number, string> = {},
): RunRequest {
  const reset = index === undefined;
  return {
    type: 'run',
    id,
    reset,
    cells: cells.flatMap((cell, cellIndex) =>
      cell.cell_type === 'code' && (reset || index === cellIndex)
        ? [{ index: cellIndex, source: sources[cellIndex] ?? cellText(cell.source) }]
        : [],
    ),
  };
}

export type WidgetRequest = {
  type: 'widget';
  id: number;
  modelId: string;
  data: Record<string, unknown>;
  buffers: number[][];
};

export type WarmRequest = { type: 'warm' };

/** Runtime lifecycle, broadcast by the worker without a request id. */
export type RuntimeEvent =
  | { type: 'progress'; stage: number; total: number; label: string }
  | { type: 'ready' }
  | { type: 'runtime-error'; message: string };

export type RunnerEvent = { id: number } & (
  | { type: 'loading' }
  | { type: 'clear-output'; index: number; wait: boolean }
  | { type: 'widgets'; state: WidgetState }
  | { type: 'cell-start'; index: number; executionCount: number }
  | { type: 'output'; index: number; output: NotebookOutput }
  | { type: 'cell-end'; index: number; success: boolean }
  | { type: 'done'; success: boolean }
  | { type: 'error'; message: string }
);

export type CellRun = {
  status: 'running' | 'completed' | 'error' | 'stopped' | 'previous';
  executionCount: number;
  outputs: NotebookOutput[];
  durationMs?: number;
};

export function appendOutput(outputs: NotebookOutput[], output: NotebookOutput): NotebookOutput[] {
  const last = outputs.at(-1);
  if (
    last?.output_type === 'stream' &&
    output.output_type === 'stream' &&
    last.name === output.name
  ) {
    return [
      ...outputs.slice(0, -1),
      { ...last, text: cellText(last.text) + cellText(output.text) },
    ];
  }
  return [...outputs, output];
}

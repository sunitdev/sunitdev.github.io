import { cellText, type NotebookCell } from './notebook-format';

/** Reader edits by cell index. Unedited cells are absent. */
export type Edits = Record<number, string>;

const MAX_SOURCE = 100_000;
const MAX_PAYLOAD = 400_000;

/** A short, stable fingerprint of a cell's published source (32-bit FNV-1a, hex). */
export function sourceFingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

// Edits are stored with the fingerprint of the code they replaced, so an edit is dropped
// rather than applied to the wrong cell after the notebook is republished.
type Entry = [index: number, fingerprint: string, source: string];

function entries(cells: NotebookCell[], edits: Edits): Entry[] {
  return Object.entries(edits).flatMap(([key, source]) => {
    const index = Number(key);
    const cell = cells[index];
    return cell?.cell_type === 'code'
      ? [[index, sourceFingerprint(cellText(cell.source)), source] satisfies Entry]
      : [];
  });
}

/** Keeps only edits that still match the published notebook. */
export function restoreEdits(cells: NotebookCell[], value: unknown): Edits {
  if (!value || typeof value !== 'object' || (value as { v?: unknown }).v !== 1) return {};
  const list = (value as { e?: unknown }).e;
  if (!Array.isArray(list)) return {};
  const edits: Edits = {};
  for (const entry of list) {
    if (!Array.isArray(entry) || entry.length !== 3) continue;
    const [index, fingerprint, source] = entry;
    const cell = Number.isInteger(index) ? cells[index] : undefined;
    if (
      cell?.cell_type !== 'code' ||
      typeof source !== 'string' ||
      source.length > MAX_SOURCE ||
      fingerprint !== sourceFingerprint(cellText(cell.source)) ||
      source === cellText(cell.source)
    ) {
      continue;
    }
    edits[index] = source;
  }
  return edits;
}

export function serializeEdits(cells: NotebookCell[], edits: Edits): string {
  return JSON.stringify({ v: 1, e: entries(cells, edits) });
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const body = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

/** Encodes edits for a URL fragment: `z.` + deflated JSON where supported, else `j.` + JSON. */
export async function encodeShareFragment(cells: NotebookCell[], edits: Edits): Promise<string> {
  const json = new TextEncoder().encode(serializeEdits(cells, edits));
  if (typeof CompressionStream === 'function') {
    return `z.${toBase64Url(await pipe(json, new CompressionStream('deflate-raw')))}`;
  }
  return `j.${toBase64Url(json)}`;
}

/** Decodes a shared fragment; anything malformed or stale yields no edits. */
export async function decodeShareFragment(cells: NotebookCell[], fragment: string): Promise<Edits> {
  try {
    const [format, data] = [fragment.slice(0, 2), fragment.slice(2)];
    if (data.length > MAX_PAYLOAD) return {};
    let bytes = fromBase64Url(data);
    if (format === 'z.') {
      if (typeof DecompressionStream !== 'function') return {};
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    } else if (format !== 'j.') {
      return {};
    }
    if (bytes.length > MAX_PAYLOAD * 4) return {};
    return restoreEdits(cells, JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return {};
  }
}

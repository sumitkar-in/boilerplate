import { readFileSync } from 'node:fs';

/**
 * Noto Sans from `@fontsource/noto-sans` (SIL Open Font License), embedded in every document, so output does
 * not depend on fonts installed on the server. Latin covers English and most European text; Latin Extended
 * adds Vietnamese, Central European and a few more. What neither has is drawn as `?` (see `drawable`).
 */
const FILES = {
  regular: 'noto-sans-latin-400-normal.woff',
  bold: 'noto-sans-latin-700-normal.woff',
  regularExt: 'noto-sans-latin-ext-400-normal.woff',
  boldExt: 'noto-sans-latin-ext-700-normal.woff',
} as const;

export type FontKey = keyof typeof FILES;

const cache = new Map<FontKey, Buffer>();

export function fontBytes(key: FontKey): Buffer {
  let bytes = cache.get(key);
  if (!bytes) {
    bytes = readFileSync(
      require.resolve(`@fontsource/noto-sans/files/${FILES[key]}`),
    );
    cache.set(key, bytes);
  }
  return bytes;
}

export const FONT_KEYS = Object.keys(FILES) as FontKey[];

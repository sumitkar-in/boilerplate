const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

const INIT = [ESC, 0x40];
const LEFT = [ESC, 0x61, 0];
const CENTER = [ESC, 0x61, 1];
const BOLD_ON = [ESC, 0x45, 1];
const BOLD_OFF = [ESC, 0x45, 0];
/** Feed past the cutter, then a partial cut. */
const CUT = [GS, 0x56, 66, 3];
/** Pulse on drawer pin 2: 50 ms on, 500 ms off. */
const DRAWER = [ESC, 0x70, 0, 25, 250];

export const RECEIPT_WIDTHS = [32, 42, 48] as const;

/**
 * Printable ASCII only. Names come from users, and a control character in one must not reach the printer
 * as a command.
 */
const FIRST_PRINTABLE = 0x20;
const LAST_PRINTABLE = 0x7e;
const DELETE = 0x7f;

const printable = (char: string) => {
  const code = char.codePointAt(0)!;
  if (code < FIRST_PRINTABLE || code === DELETE) return ' ';
  return code > LAST_PRINTABLE ? '?' : char;
};

export const plain = (text: string) =>
  Array.from(
    text.normalize('NFKD').replace(/\p{Diacritic}/gu, ''),
    printable,
  ).join('');

export type ReceiptRow =
  | {
      left: string;
      right?: string;
      bold?: boolean;
      center?: boolean;
    }
  | 'rule';

/** Left and right on one line; a left side too long for it wraps above the amount. */
export function columns(left: string, right: string, width: number): string[] {
  const l = plain(left);
  const r = plain(right);
  const room = width - r.length - 1;
  const lines: string[] = [];
  let rest = l;
  while (rest.length > room) {
    const cut = rest.lastIndexOf(' ', width);
    const at = cut > 0 ? cut : Math.min(width, rest.length);
    lines.push(rest.slice(0, at));
    rest = rest.slice(at).trimStart();
  }
  lines.push(
    rest + ' '.repeat(Math.max(1, width - rest.length - r.length)) + r,
  );
  return lines;
}

const bytes = (text: string) => [...Buffer.from(text, 'ascii'), LF];

export function receipt(
  rows: ReceiptRow[],
  width: number,
  openDrawer: boolean,
): Buffer {
  const out: number[] = [...INIT];
  for (const row of rows) {
    if (row === 'rule') {
      out.push(...LEFT, ...bytes('-'.repeat(width)));
      continue;
    }
    out.push(...(row.center ? CENTER : LEFT));
    if (row.bold) out.push(...BOLD_ON);
    for (const line of row.right === undefined
      ? wrap(plain(row.left), width)
      : columns(row.left, row.right, width))
      out.push(...bytes(line));
    if (row.bold) out.push(...BOLD_OFF);
  }
  out.push(...CUT, ...(openDrawer ? DRAWER : []));
  return Buffer.from(out);
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let rest = text;
  while (rest.length > width) {
    const cut = rest.lastIndexOf(' ', width);
    const at = cut > 0 ? cut : width;
    lines.push(rest.slice(0, at));
    rest = rest.slice(at).trimStart();
  }
  lines.push(rest);
  return lines;
}

export const drawerKick = (): Buffer => Buffer.from([...INIT, ...DRAWER]);

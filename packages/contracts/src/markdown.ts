/**
 * The subset of Markdown task descriptions use, parsed into plain data. Nothing is ever turned into HTML:
 * each client draws these pieces itself, so typed markup stays text.
 */
export type MarkdownInline =
  | { type: 'text' | 'code'; text: string }
  | { type: 'bold' | 'italic'; children: MarkdownInline[] }
  | { type: 'link'; text: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; children: MarkdownInline[] }
  | { type: 'paragraph' | 'quote'; lines: MarkdownInline[][] }
  | { type: 'bullets' | 'numbers'; items: MarkdownInline[][] }
  | { type: 'code'; text: string };

const INLINE =
  /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^[\]]+\]\([^()\s]+\)|https?:\/\/[^\s<>()[\]]+)/;

/** Only addresses that open a page or a mail: never `javascript:` or `data:`. */
export const safeHref = (href: string) => /^(https?:\/\/|mailto:)/i.test(href);

export function parseInline(text: string): MarkdownInline[] {
  // Splitting on one group leaves the matches at the odd places.
  return text.split(INLINE).flatMap((part, i): MarkdownInline[] => {
    if (!part) return [];
    if (i % 2 === 0) return [{ type: 'text', text: part }];
    if (part.startsWith('`')) return [{ type: 'code', text: part.slice(1, -1) }];
    if (part.startsWith('**'))
      return [{ type: 'bold', children: parseInline(part.slice(2, -2)) }];
    if (part.startsWith('*'))
      return [{ type: 'italic', children: parseInline(part.slice(1, -1)) }];
    if (part.startsWith('[')) {
      const at = part.indexOf('](');
      const href = part.slice(at + 2, -1);
      return safeHref(href)
        ? [{ type: 'link', text: part.slice(1, at), href }]
        : [{ type: 'text', text: part }];
    }
    // Punctuation closing a sentence is not part of the address.
    const href = part.replace(/(?<![.,;:!?])[.,;:!?]+$/, '');
    const rest = part.slice(href.length);
    return [
      { type: 'link', text: href, href },
      ...(rest ? [{ type: 'text' as const, text: rest }] : []),
    ];
  });
}

const LINE_KINDS = [
  ['bullets', /^\s*[-*]\s+(.*)$/],
  ['numbers', /^\s*\d+\.\s+(.*)$/],
  ['quote', /^>\s?(.*)$/],
] as const;

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  // The list or paragraph still being added to.
  let rows: MarkdownInline[][] = [];
  let open: MarkdownBlock['type'] | null = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const end = lines.findIndex((l, j) => j > i && l.startsWith('```'));
      const stop = end < 0 ? lines.length : end;
      blocks.push({ type: 'code', text: lines.slice(i + 1, stop).join('\n') });
      i = stop;
      open = null;
      continue;
    }
    if (!line.trim()) {
      open = null;
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, children: parseInline(heading[2]) });
      open = null;
      continue;
    }
    const kind = LINE_KINDS.find(([, pattern]) => pattern.test(line));
    const type = kind ? kind[0] : 'paragraph';
    const content = parseInline(kind ? kind[1].exec(line)![1] : line);
    if (open !== type) {
      open = type;
      rows = [];
      blocks.push(
        type === 'bullets' || type === 'numbers'
          ? { type, items: rows }
          : { type, lines: rows },
      );
    }
    rows.push(content);
  }
  return blocks;
}

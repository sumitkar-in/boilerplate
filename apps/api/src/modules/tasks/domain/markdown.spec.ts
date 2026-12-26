import { parseMarkdown } from '@boilerplate/contracts';

// The web app has no test runner, so what it draws descriptions from is checked here.
describe('description markdown', () => {
  it('reads blocks and inline marks', () => {
    expect(
      parseMarkdown(
        '## Plan\n\n- **one**\n- `two`\n\n1. three\n> said\n```\n<b>\n```',
      ),
    ).toEqual([
      { type: 'heading', level: 2, children: [{ type: 'text', text: 'Plan' }] },
      {
        type: 'bullets',
        items: [
          [{ type: 'bold', children: [{ type: 'text', text: 'one' }] }],
          [{ type: 'code', text: 'two' }],
        ],
      },
      { type: 'numbers', items: [[{ type: 'text', text: 'three' }]] },
      { type: 'quote', lines: [[{ type: 'text', text: 'said' }]] },
      { type: 'code', text: '<b>' },
    ]);
  });

  it('links only to pages and mail, and keeps markup as text', () => {
    const line = (text: string) => {
      const [block] = parseMarkdown(text);
      return block.type === 'paragraph' ? block.lines[0] : [];
    };
    expect(line('[x](https://a.test/p) https://b.test')).toEqual([
      { type: 'link', text: 'x', href: 'https://a.test/p' },
      { type: 'text', text: ' ' },
      { type: 'link', text: 'https://b.test', href: 'https://b.test' },
    ]);
    expect(line('see https://b.test/a.b.')).toEqual([
      { type: 'text', text: 'see ' },
      { type: 'link', text: 'https://b.test/a.b', href: 'https://b.test/a.b' },
      { type: 'text', text: '.' },
    ]);
    for (const bad of [
      '[x](javascript:alert)',
      '[x](data:text/html,hi)',
      '<img src=x onerror=alert>',
    ])
      expect(line(bad).every((part) => part.type === 'text')).toBe(true);
  });

  it('stays quick on input built to make patterns backtrack', () => {
    const started = Date.now();
    parseMarkdown('['.repeat(20000) + '*'.repeat(20000) + '`');
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

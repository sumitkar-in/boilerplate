import { ptSlabError } from './pt-slabs';

const slab = (
  fromMinor: string,
  toMinor: string | null,
  amountMinor = '0',
) => ({
  fromMinor,
  toMinor,
  amountMinor,
});

describe('ptSlabError', () => {
  it('accepts a table that covers every wage once', () => {
    expect(ptSlabError([slab('0', '100'), slab('100', null, '5')])).toBeNull();
  });

  it('refuses gaps, overlaps, a closed end and a missing amount', () => {
    for (const bad of [
      [],
      [slab('1', null)],
      [slab('0', '100'), slab('101', null)],
      [slab('0', '100'), slab('99', null)],
      [slab('0', '100')],
      [slab('0', null), slab('0', null)],
      [{ fromMinor: '0', toMinor: null }],
    ])
      expect(ptSlabError(bad)).not.toBeNull();
  });
});

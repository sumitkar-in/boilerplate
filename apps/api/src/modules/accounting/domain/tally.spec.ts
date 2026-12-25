import { tallyAmount, tallyXml } from './tally';

const group = (
  id: string,
  name: string,
  templateCode: string | null,
  parentId: string | null = null,
) => ({ id, name, templateCode, parentId, nature: 'asset' });

describe('Tally export', () => {
  it('writes minor units with the currency places', () => {
    expect(tallyAmount(-5n, 2)).toBe('-0.05');
    expect(tallyAmount(123456n, 3)).toBe('123.456');
    expect(tallyAmount(7n, 0)).toBe('7');
  });

  const xml = tallyXml(
    [
      group('cash', 'Cash', 'cash'),
      group('till', 'Till <floats>', null, 'cash'),
    ],
    [
      { id: 'a', code: '1', name: 'Petty & Co', groupId: 'till' },
      { id: 'b', code: '2', name: 'Cash', groupId: 'cash' },
      { id: 'c', code: '3', name: 'cash', groupId: 'cash' },
    ],
    [
      {
        number: 'JV/1',
        date: '2026-04-01',
        kind: 'journal',
        narration: '',
        lines: [
          { ledgerId: 'a', debitMinor: 1050n, creditMinor: 0n },
          { ledgerId: 'b', debitMinor: 0n, creditMinor: 1050n },
        ],
      },
    ],
    2,
  );

  it('escapes names and places groups under Tally groups', () => {
    expect(xml).toContain('<NAME>Till &lt;floats&gt;</NAME>');
    expect(xml).toContain('<PARENT>Cash-in-Hand</PARENT>');
    expect(xml).toContain('Petty &amp; Co');
  });

  it('tells apart ledgers that share a name', () => {
    expect(xml).toContain('<NAME>Cash (2)</NAME>');
    expect(xml).toContain('<NAME>cash (3)</NAME>');
  });

  it('writes a debit negative and a credit positive, summing to zero', () => {
    const amounts = [...xml.matchAll(/<AMOUNT>(.*?)<\/AMOUNT>/g)].map((m) =>
      Number(m[1]),
    );
    expect(amounts).toEqual([-10.5, 10.5]);
    expect(xml).toContain('<DATE>20260401</DATE>');
  });
});

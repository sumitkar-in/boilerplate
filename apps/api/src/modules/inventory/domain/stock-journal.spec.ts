import { stockJournal } from './stock-journal';

describe('stock journal', () => {
  it('debits inventory and credits the counter ledger when value comes in', () => {
    expect(stockJournal('receipt', 5000n)).toEqual([
      { role: 'inventory', side: 'debit', minor: 5000n },
      { role: 'stock_received_not_billed', side: 'credit', minor: 5000n },
    ]);
    expect(stockJournal('opening', 1n)[1].role).toBe('opening_balance');
  });

  it('credits inventory and debits cost when value goes out', () => {
    expect(stockJournal('issue', -700n)).toEqual([
      { role: 'inventory', side: 'credit', minor: 700n },
      { role: 'cost_of_goods_sold', side: 'debit', minor: 700n },
    ]);
    expect(stockJournal('consumption', -1n)[1].role).toBe('stock_consumption');
  });

  it('puts a gain and a loss on opposite sides of the adjustment ledger', () => {
    expect(stockJournal('adjustment', 300n)[1]).toEqual({
      role: 'stock_adjustment',
      side: 'credit',
      minor: 300n,
    });
    expect(stockJournal('adjustment', -300n)[1]).toEqual({
      role: 'stock_adjustment',
      side: 'debit',
      minor: 300n,
    });
  });

  it('debits inventory and credits cost of goods sold for a sales return', () => {
    expect(stockJournal('sales_return', 1200n)).toEqual([
      { role: 'inventory', side: 'debit', minor: 1200n },
      { role: 'cost_of_goods_sold', side: 'credit', minor: 1200n },
    ]);
  });

  it('credits inventory and debits stock received not billed for a purchase return', () => {
    expect(stockJournal('purchase_return', -900n)).toEqual([
      { role: 'inventory', side: 'credit', minor: 900n },
      { role: 'stock_received_not_billed', side: 'debit', minor: 900n },
    ]);
  });

  it('mirrors itself for a reversal and posts nothing for zero value', () => {
    const original = stockJournal('issue', -700n);
    const reversal = stockJournal('issue', 700n);
    expect(reversal.map((l) => l.side)).toEqual(
      original.map((l) => (l.side === 'debit' ? 'credit' : 'debit')),
    );
    expect(stockJournal('receipt', 0n)).toEqual([]);
  });

  it('always balances', () => {
    for (const v of [-9n, 9n, 123456789n]) {
      const [a, b] = stockJournal('adjustment', v);
      expect(a.minor).toBe(b.minor);
      expect(a.side).not.toBe(b.side);
    }
  });
});

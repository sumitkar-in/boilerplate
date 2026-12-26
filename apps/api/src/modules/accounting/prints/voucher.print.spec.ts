import { voucherPdf } from './voucher.print';

const voucher = {
  number: 'JV/1',
  typeName: 'Journal Voucher',
  date: '2026-06-01',
  currency: 'INR',
  lines: [],
} as unknown as Parameters<typeof voucherPdf>[0];

describe('voucher print settings', () => {
  it('uses its own title and footer until others are set', () => {
    const plain = voucherPdf(voucher, 'en-IN');
    expect(plain.title).toBe('Journal Voucher JV/1');
    const set = voucherPdf(voucher, 'en-IN', {
      title: 'Memo',
      footer: 'Pune only',
      terms: 'No returns',
    });
    expect(set.title).toBe('Memo JV/1');
    expect(set.footerNote).toBe('Pune only');
    expect(set.blocks).toContainEqual({ type: 'text', text: 'No returns' });
    expect(plain.blocks).not.toContainEqual({
      type: 'text',
      text: 'No returns',
    });
  });
});

import { Workbook } from 'exceljs';
import { toXlsx, xlsxRows } from './xlsx';

const limits = {
  maxRows: 100,
  maxColumns: 10,
  maxUnpackedBytes: 10 * 1024 * 1024,
};

describe('xlsx', () => {
  it('keeps amounts exact and never makes a formula', async () => {
    const money = (minor: string) => ({ money: { minor, currency: 'INR' } });
    const file = await toXlsx({
      title: 'Ledger: a/b',
      columns: [
        { key: 'name', header: 'Name' },
        { key: 'amount', header: 'Amount', money: true },
      ],
      rows: [
        { name: '=1+1', amount: money('12345') },
        { name: 'big', amount: money('900719925474099312') },
      ],
    });
    const book = new Workbook();
    await book.xlsx.load(file as unknown as ArrayBuffer);
    const sheet = book.worksheets[0];
    expect(sheet.getCell('A2').value).toBe('=1+1');
    expect(sheet.getCell('B2').value).toBe(123.45);
    expect(sheet.getCell('B3').value).toBe('9007199254740993.12');
  });

  it('reads text as typed, including leading zeros', async () => {
    const book = new Workbook();
    const sheet = book.addWorksheet('s');
    sheet.addRow(['code', 'name']);
    sheet.addRow(['001', 'A']);
    sheet.addRow([7, 'B']).getCell(1).numFmt = '000';
    const file = Buffer.from(await book.xlsx.writeBuffer());
    expect(await xlsxRows(file, limits)).toEqual([
      ['code', 'name'],
      ['001', 'A'],
      ['007', 'B'],
    ]);
  });

  it('refuses a sheet that is too wide', async () => {
    const book = new Workbook();
    book.addWorksheet('s').getCell('XFD1').value = 'x';
    const file = Buffer.from(await book.xlsx.writeBuffer());
    await expect(xlsxRows(file, limits)).rejects.toThrow('columns');
  });

  it('refuses files that are too big or not workbooks', async () => {
    const book = new Workbook();
    const sheet = book.addWorksheet('s');
    for (let i = 0; i < 200; i += 1) sheet.addRow(['x'.repeat(100)]);
    const file = Buffer.from(await book.xlsx.writeBuffer());
    await expect(xlsxRows(file, limits)).rejects.toThrow('more than');
    await expect(
      xlsxRows(file, { ...limits, maxUnpackedBytes: 1000 }),
    ).rejects.toThrow('too large');
    await expect(xlsxRows(Buffer.from('a,b'), limits)).rejects.toThrow(
      'Not a readable',
    );
  });
});

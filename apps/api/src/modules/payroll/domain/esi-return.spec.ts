import { esiSheet } from './esi-return';

describe('esiSheet', () => {
  it('writes whole days and rupees, and quotes what a sheet would misread', () => {
    const [header, row] = esiSheet([
      {
        ipNumber: '1234567890',
        name: '=Rao, Asha',
        days: 29.5,
        wageMinor: 1_550_050n,
        lastWorkingDay: '15/04/2026',
      },
    ]).split('\r\n');
    expect(header.startsWith('IP Number,IP Name,')).toBe(true);
    expect(row).toBe('1234567890,"\'=Rao, Asha",30,15501,,15/04/2026');
  });
});

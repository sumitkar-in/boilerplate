import { unitText } from './unit-text';

describe('unit text on prints', () => {
  it('names both IMEIs, a serial, or a batch, and nothing for plain items', () => {
    expect(unitText({ tracking: 'imei', lotNo: '1', imei2: '2' })).toBe(
      'IMEI 1 / 2',
    );
    expect(unitText({ tracking: 'serial', lotNo: 'A9' })).toBe('S/N A9');
    expect(unitText({ tracking: 'batch', lotNo: 'B1' })).toBe('Batch B1');
    expect(unitText({ tracking: 'none' })).toBe('');
  });
});

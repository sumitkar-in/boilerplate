import { PiiService } from './pii.service';

const service = (secretKeys: string, indexKey: string) =>
  new PiiService({ secretKeys, indexKey });
const scope = { tenantId: 't1', employeeId: 'e1', kind: 'tax_id' };

describe('PiiService', () => {
  const pii = service(`k1:${'12'.repeat(32)}`, '34'.repeat(32));

  it('seals a value and opens it only in its own scope', () => {
    const sealed = pii.seal(scope, 'ABCDE1234F');
    expect(sealed).not.toContain('ABCDE1234F');
    expect(pii.open(scope, sealed)).toBe('ABCDE1234F');
    expect(() => pii.open({ ...scope, employeeId: 'e2' }, sealed)).toThrow();
    expect(() => pii.open({ ...scope, tenantId: 't2' }, sealed)).toThrow();
  });

  it('reads values stored before encryption', () => {
    expect(pii.open(scope, 'ABCDE1234F')).toBe('ABCDE1234F');
  });

  it('indexes equal values alike within a tenant only', () => {
    expect(pii.index('t1', 'tax_id', 'A')).toBe(pii.index('t1', 'tax_id', 'A'));
    expect(pii.index('t1', 'tax_id', 'A')).not.toBe(
      pii.index('t2', 'tax_id', 'A'),
    );
  });

  it('refuses to write without keys', () => {
    expect(() => service('', '').seal(scope, 'x')).toThrow(/HR_PII_KEYS/);
  });
});

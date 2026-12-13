import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuleError, RuleSet, loadRuleSet, type RuleFile } from './index';

const rule = (over: Partial<RuleFile> = {}): RuleFile => ({
  code: 'pf',
  version: 1,
  effectiveFrom: '2024-04-01',
  effectiveTo: '2025-03-31',
  verified: false,
  data: { rateBp: 1200 },
  ...over,
});

describe('RuleSet', () => {
  const set = new RuleSet([
    rule(),
    rule({
      version: 2,
      effectiveFrom: '2025-04-01',
      effectiveTo: null,
      data: { rateBp: 1300 },
    }),
  ]);
  it('resolves the version effective on a date, boundaries inclusive', () => {
    expect(set.resolve('pf', '2025-03-31').version).toBe(1);
    expect(set.resolve('pf', '2025-04-01').version).toBe(2);
    expect(
      set.resolve<{ rateBp: number }>('pf', '2099-01-01').data.rateBp,
    ).toBe(1300);
  });
  it('throws when nothing is effective or the date is bad', () => {
    expect(() => set.resolve('pf', '2024-03-31')).toThrow(RuleError);
    expect(() => set.resolve('nope', '2025-01-01')).toThrow(RuleError);
    expect(() => set.resolve('pf', '2025-02-30')).toThrow(RuleError);
  });
  it('lists codes, versions and unverified presets', () => {
    expect(set.codes()).toEqual(['pf']);
    expect(set.versions('pf')).toHaveLength(2);
    expect(set.unverified()).toHaveLength(2);
    expect(new RuleSet([rule({ verified: true })]).unverified()).toHaveLength(
      0,
    );
  });
  it('returns frozen rules', () => {
    expect(Object.isFrozen(set.resolve('pf', '2025-01-01'))).toBe(true);
  });
  it('rejects invalid files', () => {
    const bad = (r: Partial<RuleFile>) => () => new RuleSet([rule(r)]);
    expect(bad({ code: '' })).toThrow(RuleError);
    expect(bad({ version: 0 })).toThrow(RuleError);
    expect(bad({ verified: undefined })).toThrow(RuleError);
    expect(bad({ data: undefined })).toThrow(RuleError);
    expect(bad({ effectiveFrom: '2024-4-1' })).toThrow(RuleError);
    expect(bad({ effectiveTo: '2024-01-01' })).toThrow(RuleError);
    expect(() => new RuleSet([null as never])).toThrow(RuleError);
  });
  it('rejects duplicate versions and overlapping ranges', () => {
    expect(() => new RuleSet([rule(), rule()])).toThrow(/duplicate/);
    expect(
      () =>
        new RuleSet([
          rule(),
          rule({ version: 2, effectiveFrom: '2025-03-31', effectiveTo: null }),
        ]),
    ).toThrow(/overlap/);
    expect(
      () =>
        new RuleSet([
          rule({ effectiveTo: null }),
          rule({ version: 2, effectiveFrom: '2030-01-01', effectiveTo: null }),
        ]),
    ).toThrow(/overlap/);
  });
});

describe('loadRuleSet', () => {
  it('loads single-object and array files, rejects bad JSON', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rules-'));
    writeFileSync(join(dir, 'a.json'), JSON.stringify(rule()));
    writeFileSync(join(dir, 'b.json'), JSON.stringify([rule({ code: 'esi' })]));
    writeFileSync(join(dir, 'ignore.txt'), 'x');
    expect(loadRuleSet(dir).codes()).toEqual(['esi', 'pf']);
    writeFileSync(join(dir, 'c.json'), '{nope');
    expect(() => loadRuleSet(dir)).toThrow(/invalid JSON/);
  });
});

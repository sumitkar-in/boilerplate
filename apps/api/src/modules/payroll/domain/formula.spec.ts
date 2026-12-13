import { Rational } from '../../../core/money';
import {
  PayrollRuleError,
  dependencyOrder,
  evaluate,
  parseFormula,
  referencesOf,
} from './formula';

const vars = (o: Record<string, bigint>) =>
  new Map(Object.entries(o).map(([k, v]) => [k, new Rational(v)]));
const run = (src: string, o: Record<string, bigint> = {}) => {
  const r = evaluate(parseFormula(src), vars(o));
  return `${r.num}/${r.den}`;
};

describe('formula', () => {
  it('computes exactly with decimals and precedence', () => {
    expect(run('BASIC * 0.4', { BASIC: 50000n })).toBe('20000/1');
    expect(run('1 + 2 * 3')).toBe('7/1');
    expect(run('(1 + 2) * 3')).toBe('9/1');
    expect(run('10 / 4')).toBe('5/2');
    expect(run('-5 + 2')).toBe('-3/1');
  });
  it('min and max', () => {
    expect(run('min(BASIC, 15000) * 0.12', { BASIC: 20000n })).toBe('1800/1');
    expect(run('max(1, 2, 3)')).toBe('3/1');
  });
  it('refuses anything else', () => {
    expect(() => parseFormula('process.exit()')).toThrow(PayrollRuleError);
    expect(() => parseFormula('1 +')).toThrow(PayrollRuleError);
    expect(() => parseFormula('1 ; 2')).toThrow(PayrollRuleError);
    expect(() => run('X + 1')).toThrow(/Unknown name X/);
    expect(() => run('1 / 0')).toThrow(/Division by zero/);
  });
  it('lists references and orders dependencies', () => {
    expect(referencesOf(parseFormula('BASIC * 0.4 + min(HRA, 5)'))).toEqual([
      'BASIC',
      'HRA',
    ]);
    expect(
      dependencyOrder([
        { code: 'PF', refs: ['BASIC'] },
        { code: 'BASIC', refs: [] },
        { code: 'NET', refs: ['PF', 'BASIC'] },
      ]),
    ).toEqual(['BASIC', 'PF', 'NET']);
    expect(() =>
      dependencyOrder([
        { code: 'A', refs: ['B'] },
        { code: 'B', refs: ['A'] },
      ]),
    ).toThrow(/loop/);
  });
});

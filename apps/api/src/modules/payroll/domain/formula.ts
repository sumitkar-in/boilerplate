import { Rational } from '../../../core/money';

/** A broken payroll rule or formula; the service maps it to 400. */
export class PayrollRuleError extends Error {}

type Token =
  { t: 'num'; v: Rational } | { t: 'id'; v: string } | { t: 'op'; v: string };

const FUNCS = new Set(['min', 'max']);

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|([-+*/(),]))/y;
  let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m)
      throw new PayrollRuleError(`Unexpected character at ${pos} in "${src}"`);
    pos = re.lastIndex;
    if (m[1] !== undefined)
      out.push({ t: 'num', v: Rational.fromDecimal(m[1]) });
    else if (m[2] !== undefined) out.push({ t: 'id', v: m[2] });
    else out.push({ t: 'op', v: m[3] });
  }
  return out;
}

export type Expr =
  | { k: 'num'; v: Rational }
  | { k: 'ref'; name: string }
  | { k: 'neg'; e: Expr }
  | { k: 'bin'; op: string; l: Expr; r: Expr }
  | { k: 'fn'; name: string; args: Expr[] };

/** Recursive-descent parser: no eval, no property access, only numbers, names, + - * /, parentheses, min, max. */
export function parseFormula(src: string): Expr {
  const toks = tokenize(src);
  let i = 0;
  const peek = () => toks[i];
  const eat = (v?: string) => {
    const tk = toks[i++];
    if (!tk || (v !== undefined && !(tk.t === 'op' && tk.v === v)))
      throw new PayrollRuleError(`Expected "${v ?? 'a value'}" in "${src}"`);
    return tk;
  };
  const primary = (): Expr => {
    const tk = peek();
    if (!tk) throw new PayrollRuleError(`The formula ends too soon: "${src}"`);
    if (tk.t === 'num') {
      i++;
      return { k: 'num', v: tk.v };
    }
    if (tk.t === 'id') {
      i++;
      if (peek()?.t === 'op' && (peek() as { v: string }).v === '(') {
        if (!FUNCS.has(tk.v))
          throw new PayrollRuleError(`Unknown function ${tk.v}`);
        eat('(');
        const args: Expr[] = [expr()];
        while (peek()?.t === 'op' && (peek() as { v: string }).v === ',') {
          eat(',');
          args.push(expr());
        }
        eat(')');
        return { k: 'fn', name: tk.v, args };
      }
      return { k: 'ref', name: tk.v };
    }
    if (tk.v === '(') {
      eat('(');
      const e = expr();
      eat(')');
      return e;
    }
    if (tk.v === '-') {
      i++;
      return { k: 'neg', e: primary() };
    }
    throw new PayrollRuleError(`Unexpected "${tk.v}" in "${src}"`);
  };
  const term = (): Expr => {
    let l = primary();
    while (
      peek()?.t === 'op' &&
      ['*', '/'].includes((peek() as { v: string }).v)
    ) {
      const op = (eat() as { v: string }).v;
      l = { k: 'bin', op, l, r: primary() };
    }
    return l;
  };
  const expr = (): Expr => {
    let l = term();
    while (
      peek()?.t === 'op' &&
      ['+', '-'].includes((peek() as { v: string }).v)
    ) {
      const op = (eat() as { v: string }).v;
      l = { k: 'bin', op, l, r: term() };
    }
    return l;
  };
  const e = expr();
  if (i < toks.length)
    throw new PayrollRuleError(`Unexpected trailing input in "${src}"`);
  return e;
}

/** The names a formula refers to, so components can be calculated in dependency order. */
export function referencesOf(e: Expr): string[] {
  switch (e.k) {
    case 'num':
      return [];
    case 'ref':
      return [e.name];
    case 'neg':
      return referencesOf(e.e);
    case 'bin':
      return [...referencesOf(e.l), ...referencesOf(e.r)];
    case 'fn':
      return e.args.flatMap(referencesOf);
  }
}

const cmp = (a: Rational, b: Rational) => {
  const d = a.num * b.den - b.num * a.den;
  return d < 0n ? -1 : d > 0n ? 1 : 0;
};

/** Exact evaluation; a missing name is an error, never a silent zero. */
export function evaluate(
  e: Expr,
  vars: ReadonlyMap<string, Rational>,
): Rational {
  switch (e.k) {
    case 'num':
      return e.v;
    case 'ref': {
      const v = vars.get(e.name);
      if (!v) throw new PayrollRuleError(`Unknown name ${e.name}`);
      return v;
    }
    case 'neg':
      return new Rational(0n).add(evaluate(e.e, vars).mul(-1n));
    case 'bin': {
      const l = evaluate(e.l, vars);
      const r = evaluate(e.r, vars);
      if (e.op === '+') return l.add(r);
      if (e.op === '-') return l.add(r.mul(-1n));
      if (e.op === '*') return l.mul(r);
      if (r.isZero())
        throw new PayrollRuleError('Division by zero in a formula');
      return l.div(r);
    }
    case 'fn': {
      const vals = e.args.map((a) => evaluate(a, vars));
      return vals.reduce((a, b) =>
        (e.name === 'min' ? cmp(b, a) < 0 : cmp(b, a) > 0) ? b : a,
      );
    }
  }
}

/** Orders components so each comes after every component its formula names. A cycle is an error. */
export function dependencyOrder(
  items: Array<{ code: string; refs: string[] }>,
): string[] {
  const codes = new Set(items.map((i) => i.code));
  const done: string[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const byCode = new Map(items.map((i) => [i.code, i]));
  const visit = (code: string) => {
    if (state.get(code) === 'done') return;
    if (state.get(code) === 'visiting')
      throw new PayrollRuleError(
        `Formulas refer to each other in a loop at ${code}`,
      );
    state.set(code, 'visiting');
    for (const r of byCode.get(code)!.refs) if (codes.has(r)) visit(r);
    state.set(code, 'done');
    done.push(code);
  };
  for (const i of items) visit(i.code);
  return done;
}

/**
 * Dated, versioned rule data (tax slabs, statutory rates, ...). Rates are never constants in code:
 * calculations ask `RuleSet.resolve(code, asOf)` and get the version effective on that date.
 * Presets ship with `verified: false` (planning defaults) until an adviser signs them off.
 */
export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuleError';
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface RuleFile<T = unknown> {
  /** Stable identifier, e.g. "gst.rates", "payroll.pf". */
  code: string;
  /** Monotonic integer per code. A published version is immutable; change = new version. */
  version: number;
  /** Inclusive, YYYY-MM-DD. */
  effectiveFrom: string;
  /** Inclusive, YYYY-MM-DD; omitted/null = open ended. */
  effectiveTo?: string | null;
  /** False until a qualified adviser verified it against the current notification. */
  verified: boolean;
  source?: string;
  data: T;
}

function assertDate(value: string, field: string, code: string): void {
  const valid =
    ISO_DATE.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
  if (!valid)
    throw new RuleError(
      `${code}: ${field} "${value}" is not a valid YYYY-MM-DD date`,
    );
}

export function validateRuleFile(rule: RuleFile): void {
  if (!rule || typeof rule.code !== 'string' || !rule.code)
    throw new RuleError('Rule has no code');
  if (!Number.isInteger(rule.version) || rule.version < 1) {
    throw new RuleError(`${rule.code}: version must be a positive integer`);
  }
  if (typeof rule.verified !== 'boolean') {
    throw new RuleError(
      `${rule.code}@${rule.version}: "verified" must be explicit`,
    );
  }
  if (rule.data === undefined || rule.data === null) {
    throw new RuleError(`${rule.code}@${rule.version}: data is required`);
  }
  assertDate(rule.effectiveFrom, 'effectiveFrom', rule.code);
  if (rule.effectiveTo != null) {
    assertDate(rule.effectiveTo, 'effectiveTo', rule.code);
    if (rule.effectiveTo < rule.effectiveFrom) {
      throw new RuleError(
        `${rule.code}@${rule.version}: effectiveTo is before effectiveFrom`,
      );
    }
  }
}

export class RuleSet {
  private readonly byCode = new Map<string, RuleFile[]>();

  constructor(rules: RuleFile[]) {
    for (const rule of rules) {
      validateRuleFile(rule);
      const list = this.byCode.get(rule.code) ?? [];
      if (list.some((r) => r.version === rule.version)) {
        throw new RuleError(`${rule.code}: duplicate version ${rule.version}`);
      }
      list.push(Object.freeze({ ...rule }));
      this.byCode.set(rule.code, list);
    }
    for (const [code, list] of this.byCode) {
      list.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
      for (let i = 1; i < list.length; i++) {
        const prevEnd = list[i - 1].effectiveTo ?? '9999-12-31';
        if (prevEnd >= list[i].effectiveFrom) {
          throw new RuleError(
            `${code}: versions ${list[i - 1].version} and ${list[i].version} overlap`,
          );
        }
      }
    }
  }

  codes(): string[] {
    return [...this.byCode.keys()].sort();
  }

  versions<T = unknown>(code: string): RuleFile<T>[] {
    return (this.byCode.get(code) ?? []) as RuleFile<T>[];
  }

  /** Version effective on `asOf` (YYYY-MM-DD). Throws if none is. */
  resolve<T = unknown>(code: string, asOf: string): RuleFile<T> {
    assertDate(asOf, 'asOf', code);
    const hit = this.versions<T>(code).find(
      (r) => r.effectiveFrom <= asOf && asOf <= (r.effectiveTo ?? '9999-12-31'),
    );
    if (!hit) throw new RuleError(`${code}: no rule effective on ${asOf}`);
    return hit;
  }

  /** Rules still carrying planning defaults; surface these before enabling a tenant. */
  unverified(): RuleFile[] {
    return [...this.byCode.values()].flat().filter((r) => !r.verified);
  }
}

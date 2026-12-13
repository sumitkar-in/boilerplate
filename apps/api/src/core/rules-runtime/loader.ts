import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RuleError, RuleSet, type RuleFile } from './rules';

/** Loads every `*.json` rule file under `dir` (non-recursive) into a validated RuleSet. */
export function loadRuleSet(dir: string): RuleSet {
  const rules: RuleFile[] = [];
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch (e) {
      throw new RuleError(`${file}: invalid JSON (${(e as Error).message})`);
    }
    if (Array.isArray(parsed)) rules.push(...(parsed as RuleFile[]));
    else rules.push(parsed as RuleFile);
  }
  return new RuleSet(rules);
}

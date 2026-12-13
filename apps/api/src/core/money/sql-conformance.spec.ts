import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Money conformance (docs/architecture/MONEY.md M1, M2, M10), enforced by the normal test gate:
 *  - no REAL / FLOAT / DOUBLE PRECISION / MONEY column in any migration;
 *  - in business modules, money-named columns are BIGINT, and a table with money has a currency column;
 *  - columns ending `_minor` are BIGINT everywhere.
 */
const ROOT = resolve(__dirname, '../../../../..');
const BUSINESS_MODULES = ['crm', 'accounting', 'people', 'payroll'];
const MONEY_COLUMN =
  /(amount|price|total|tax|fee|balance|gross|net|salary|wage|cost|debit|credit)/i;
const FLOAT_TYPE = /\b(real|float\d*|double\s+precision|money)\b/i;

interface Column {
  table: string;
  name: string;
  type: string;
  file: string;
}

export function parseColumns(sql: string, file: string): Column[] {
  const cols: Column[] = [];
  const re =
    /create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."]+)\s*\(([\s\S]*?)\n\)\s*;/gi;
  for (const m of sql.matchAll(re)) {
    for (const line of m[2].split('\n')) {
      const c =
        /^\s*"?([a-z_][a-z0-9_]*)"?\s+([a-z]+(?:\s+precision)?(?:\s*\([^)]*\))?)/i.exec(
          line,
        );
      if (!c || /^(primary|unique|foreign|check|constraint)$/i.test(c[1]))
        continue;
      cols.push({ table: m[1], name: c[1], type: c[2].toLowerCase(), file });
    }
  }
  return cols;
}

function migrationFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .map((f) => join(dir, f));
}

const modulesDir = join(ROOT, 'apps/api/src/modules');
const allFiles = [
  ...migrationFiles(join(ROOT, 'drizzle/tenant')),
  ...migrationFiles(join(ROOT, 'drizzle/core')),
  ...readdirSync(modulesDir).flatMap((m) =>
    migrationFiles(join(modulesDir, m, 'migrations')),
  ),
];
const columnsOf = (files: string[]) =>
  files.flatMap((f) => parseColumns(readFileSync(f, 'utf8'), f));

describe('SQL money conformance', () => {
  it('parses columns (sanity)', () => {
    const cols = parseColumns(
      'CREATE TABLE IF NOT EXISTS t (\n  id uuid PRIMARY KEY,\n  amount_minor bigint NOT NULL,\n  currency char(3) NOT NULL,\n  PRIMARY KEY (id)\n);',
      'x.sql',
    );
    expect(cols.map((c) => `${c.name}:${c.type}`)).toEqual([
      'id:uuid',
      'amount_minor:bigint',
      'currency:char(3)',
    ]);
    expect(allFiles.length).toBeGreaterThan(0);
  });

  it('has no float or money column types in any migration', () => {
    const bad = columnsOf(allFiles).filter((c) => FLOAT_TYPE.test(c.type));
    expect(bad.map((c) => `${c.file}: ${c.table}.${c.name} ${c.type}`)).toEqual(
      [],
    );
  });

  it('keeps *_minor columns BIGINT', () => {
    const bad = columnsOf(allFiles).filter(
      (c) => /_minor$/.test(c.name) && c.type !== 'bigint',
    );
    expect(bad.map((c) => `${c.table}.${c.name} ${c.type}`)).toEqual([]);
  });

  it('business modules store money as BIGINT with a currency column', () => {
    const files = BUSINESS_MODULES.flatMap((m) =>
      migrationFiles(join(modulesDir, m, 'migrations')),
    );
    const cols = columnsOf(files);
    const badType = cols.filter(
      (c) =>
        MONEY_COLUMN.test(c.name) &&
        /(numeric|decimal|int|integer|smallint)/.test(c.type) &&
        c.type !== 'bigint',
    );
    expect(badType.map((c) => `${c.table}.${c.name} ${c.type}`)).toEqual([]);
    const tables = new Set(
      cols
        .filter((c) => c.type === 'bigint' && MONEY_COLUMN.test(c.name))
        .map((c) => c.table),
    );
    const missingCurrency = [...tables].filter(
      (t) => !cols.some((c) => c.table === t && /currency/.test(c.name)),
    );
    expect(missingCurrency).toEqual([]);
  });
});

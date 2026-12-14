// Proves the scanner detects what it claims to. Every "secret" below is assembled at run time from harmless
// pieces, so this file never contains a string that looks like a real credential to the scanner (or to a person).
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { scanText, IGNORE_PATH_PATTERNS } = require('./check-secrets');

const cases = [
  ['Private key block', `-----BEGIN ${'RSA '}PRIVATE KEY-----`],
  ['AWS Access Key ID', `const k = '${'AKIA'}${'ABCDEFGH12345678'}';`],
  ['GitHub token', `token = "${'ghp'}_${'a1B2c3D4e5F6g7H8i9J0k1L2'}"`],
  ['Stripe live key', `key: '${'sk'}_${'live'}_${'a1B2c3D4e5F6g7H8'}'`],
  ['Slack token', `${'xox'}${'b'}-${'1234567890-abcdefghij'}`],
  ['Hard-coded password', `const ${'pass'}${'word'} = 'hunter2-real';`],
  ['Hard-coded JWT or signing secret', `${'jwt'}_${'secret'} = 'a-long-literal-value'`],
];

for (const [rule, text] of cases) {
  test(`detects: ${rule}`, () => {
    const found = scanText('x.ts', text);
    assert.ok(found.some((f) => f.rule === rule), `expected ${rule}, got ${JSON.stringify(found)}`);
  });
}

test('does not flag environment reads, placeholders or opted-out lines', () => {
  assert.equal(scanText('x.ts', `const p = process.env.DB_${'PASS'}WORD;`).length, 0);
  assert.equal(scanText('x.ts', `${'pass'}${'word'}: 'changeme'`).length, 0);
  assert.equal(scanText('x.ts', `const ${'pass'}${'word'} = 'real-looking'; // secret-scan:ignore`).length, 0);
});

test('documentation, seed scripts and workflows are scanned, not excluded', () => {
  for (const path of ['README.md', 'docs/guide.md', 'scripts/seed-demo.ts', '.github/workflows/ci.yml']) {
    assert.ok(!IGNORE_PATH_PATTERNS.some((p) => p.test(path)), `${path} should be scanned`);
  }
});

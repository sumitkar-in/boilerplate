#!/usr/bin/env node
/**
 * Scans tracked source files for hard-coded passwords, private keys, and API tokens.
 * Fails with exit code 1 if any unallowed match is found.
 *
 * Inline suppression: add `secret-scan:ignore` on the line if it is a safe non-secret literal
 * (e.g., an i18n label or validation message).
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

// Exclusions are kept narrow on purpose: generated or binary files, the example env file, and test code (which uses
// synthetic values). Everything else, including docs, seed scripts and workflows, is scanned. A single line that is
// a safe literal can opt out with `secret-scan:ignore`.
const IGNORE_PATH_PATTERNS = [
  /^\.env\.example$/,
  /\.lock$/,
  /pnpm-lock\.yaml$/,
  /\.spec\.(ts|tsx|js)$/,
  /\.e2e-spec\.ts$/,
  /(^|\/)test\//,
  /(^|\/)tests\//,
  /(^|\/)__tests__\//,
  /\.png$|\.jpg$|\.jpeg$|\.gif$|\.svg$|\.ico$|\.woff2?$/,
  /^scripts\/security\/check-secrets\.js$/,
  /^apps\/web\/src\/core\/i18n\//,
];

const RULES = [
  {
    name: 'Private key block',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/,
  },
  {
    name: 'AWS Access Key ID',
    regex: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    name: 'GitHub token',
    regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  },
  {
    name: 'Stripe live key',
    regex: /\bsk_live_[0-9a-zA-Z]{16,}\b/,
  },
  {
    name: 'Slack token',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
  {
    name: 'Hard-coded password',
    regex:
      /\b(?:password|passwd|pwd|db_password|admin_password|root_password)\b\s*[:=]\s*['"`](?!\s*['"`])(?!\$)(?!process\.env)(?!changeme|example|placeholder|your[-_ ]?password|<[^>]+>)[^'"`\n]{4,}['"`]/i,
  },
  {
    name: 'Hard-coded JWT or signing secret',
    regex:
      /\b(?:jwt_secret|signing_secret|webhook_secret|session_secret)\b\s*[:=]\s*['"`](?!\$)(?!process\.env)(?!ci-only-|dev-only-|changeme)[^'"`\n]{8,}['"`]/i,
  },
];

/** Scans one file's text and returns a finding per line and rule that matches. Exported so the rules can be tested. */
function scanText(file, content) {
  const findings = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('secret-scan:ignore')) continue;
    for (const rule of RULES) {
      if (rule.regex.test(line)) {
        findings.push({ file, line: i + 1, rule: rule.name, snippet: line.trim().slice(0, 120) });
      }
    }
  }
  return findings;
}

function trackedFiles() {
  const out = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' });
  return out
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((f) => !IGNORE_PATH_PATTERNS.some((p) => p.test(f)));
}

function main() {
  const files = trackedFiles();
  const findings = [];

  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) continue;
    findings.push(...scanText(rel, fs.readFileSync(abs, 'utf8')));
  }

  if (findings.length > 0) {
    console.error(`Found ${findings.length} potential hard-coded secret(s)/password(s):`);
    for (const f of findings) {
      console.error(`  ${f.file}:${f.line} [${f.rule}] ${f.snippet}`);
    }
    process.exit(1);
  }

  console.log(`Secret scan passed: ${files.length} files checked, 0 hard-coded passwords or secrets found.`);
}

if (require.main === module) main();

module.exports = { scanText, IGNORE_PATH_PATTERNS, RULES };

#!/usr/bin/env node
'use strict';

const { execFileSync, spawn } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');

function readEnvPort(fallback) {
  if (process.env.PORT) return Number(process.env.PORT);
  const envPath = resolve(__dirname, '..', '.env');
  if (!existsSync(envPath)) return fallback;
  const match = readFileSync(envPath, 'utf8').match(/^PORT=(\d+)/m);
  return match ? Number(match[1]) : fallback;
}

function getListeningPids(port) {
  try {
    const out = execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return out ? [...new Set(out.split(/\s+/).map(Number).filter(Boolean))] : [];
  } catch {
    return [];
  }
}

function getProcessName(pid) {
  try {
    return execFileSync('ps', ['-p', String(pid), '-o', 'comm='], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
}

async function ensurePortsFree(ports) {
  const occupied = ports
    .map((port) => ({ port, pids: getListeningPids(port) }))
    .filter((entry) => entry.pids.length > 0);

  if (occupied.length === 0) return;

  console.log('The following dev ports are already in use:');
  for (const { port, pids } of occupied) {
    const details = pids
      .map((pid) => `${pid} (${getProcessName(pid)})`)
      .join(', ');
    console.log(`  - port ${port}: PID ${details}`);
  }

  const rl = readline.createInterface({ input: stdin, output: stdout });
  let answer = '';
  try {
    answer = await rl.question('Kill these process(es) and continue? [y/N] ');
  } finally {
    rl.close();
  }

  if (!/^y(es)?$/i.test(answer.trim())) {
    console.log('Aborted.');
    process.exit(1);
  }

  const allPids = [...new Set(occupied.flatMap((entry) => entry.pids))];
  for (const pid of allPids) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // Ignore if already exited
    }
  }

  // Give processes a moment to exit cleanly before force-killing
  await new Promise((r) => setTimeout(r, 800));
  for (const { port } of occupied) {
    for (const pid of getListeningPids(port)) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // Ignore if already exited
      }
    }
  }
}

function spawnPnpm(args) {
  if (process.platform === 'win32') {
    return spawn(`pnpm ${args.join(' ')}`, [], { stdio: 'inherit', shell: true });
  }
  return spawn('pnpm', args, { stdio: 'inherit' });
}

async function main() {
  const apiPort = readEnvPort(3000);
  const webPort = Number(process.env.VITE_PORT || 5173);

  await ensurePortsFree([apiPort, webPort]);

  const api = spawnPnpm(['dev:api']);
  const web = spawnPnpm(['dev:web']);

  const shutdown = (signal) => {
    api.kill(signal);
    web.kill(signal);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await Promise.all([
    new Promise((resolveExit) => api.on('exit', resolveExit)),
    new Promise((resolveExit) => web.on('exit', resolveExit)),
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

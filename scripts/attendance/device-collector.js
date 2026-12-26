#!/usr/bin/env node
/**
 * Runs on the company's own network. Takes the attendance log ZKTeco and eSSL terminals push (the "ADMS" or "cloud
 * server" setting) and forwards it to the API with an API key. See docs/modules/ATTENDANCE-DEVICES.md.
 *
 * A terminal is told "OK" only after the API has accepted its lines, so it keeps and resends anything else. Nothing
 * other than the attendance log is forwarded or kept: user lists, fingerprint and face templates are dropped.
 */
const http = require('node:http');

const MAX_BODY_BYTES = 2_000_000;
// Stays under the API's default request size once wrapped in JSON.
const CHUNK_BYTES = 60_000;

/**
 * The reply to a terminal's first request. Stamp 0 asks for everything it has not had acknowledged; repeats cost
 * nothing because the API counts a read once. TransFlag asks for the attendance log only. No TimeZone: the
 * terminal's clock is left as it is, and the zone registered for it is used to read its times.
 */
const options = (serial) =>
  [
    `GET OPTION FROM: ${serial}`,
    'Stamp=0',
    'ATTLOGStamp=0',
    'OpStamp=0',
    'PhotoStamp=0',
    'ErrorDelay=60',
    'Delay=30',
    'TransTimes=00:00;12:00',
    'TransInterval=1',
    'TransFlag=1000000000',
    'Realtime=1',
    'Encrypt=0',
    '',
  ].join('\n');

function chunks(text) {
  const out = [''];
  for (const line of text.split(/\r?\n/).filter((l) => l.trim())) {
    if (out[out.length - 1].length + line.length + 1 > CHUNK_BYTES) out.push('');
    out[out.length - 1] += `${line}\n`;
  }
  return out.filter(Boolean);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on('data', (part) => {
      size += part.length;
      if (size <= MAX_BODY_BYTES) parts.push(part);
    });
    req.on('end', () => (size > MAX_BODY_BYTES ? reject(new Error('too large')) : resolve(Buffer.concat(parts).toString('utf8'))));
    req.on('error', reject);
  });
}

function createCollector({ apiUrl, tenant, apiKey, serials, log = console }) {
  const allowed = new Set(serials);

  async function forward(serial, text) {
    const total = { read: 0, added: 0, bad: 0 };
    for (const chunk of chunks(text)) {
      const res = await fetch(`${apiUrl.replace(/\/$/, '')}/api/v1/attendance/device-logs`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}`, 'x-tenant-id': tenant },
        body: JSON.stringify({ serial, log: chunk }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`the API answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const result = await res.json();
      const lines = chunk.split('\n');
      for (const number of result.badLines)
        log.warn(`${serial}: line not understood: ${JSON.stringify(lines[number - 1])}`);
      total.read += result.read;
      total.added += result.added;
      total.bad += result.badLines.length;
    }
    // Nothing understood means a format we do not know: the terminal must keep the records.
    if (!total.read && total.bad) throw new Error('no line could be read');
    return total.added;
  }

  return http.createServer(async (req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { 'content-type': 'text/plain' });
      res.end(body);
    };
    try {
      const url = new URL(req.url, 'http://collector');
      const serial = url.searchParams.get('SN') ?? '';
      if (!url.pathname.startsWith('/iclock/')) return reply(404, 'Not found');
      if (!allowed.has(serial)) {
        log.warn(`Refused a device that is not listed: ${JSON.stringify(serial.slice(0, 40))}`);
        return reply(403, 'Unknown device');
      }
      const cdata = url.pathname === '/iclock/cdata';
      if (cdata && req.method === 'GET') return reply(200, options(serial));
      if (!cdata || url.searchParams.get('table') !== 'ATTLOG') {
        // User lists, photos and templates of any size: thrown away unread, and acknowledged so they are not resent.
        req.resume();
        return req.on('end', () => reply(200, 'OK'));
      }
      const body = await readBody(req);
      const lines = body.split(/\r?\n/).filter((l) => l.trim()).length;
      const added = await forward(serial, body);
      log.info(`${serial}: ${lines} lines, ${added} new punches`);
      return reply(200, `OK: ${lines}`);
    } catch (error) {
      log.error(`Could not forward: ${error.message}`);
      return reply(503, 'Try again');
    }
  });
}

function main() {
  const env = process.env;
  const missing = ['COLLECTOR_API_URL', 'COLLECTOR_TENANT', 'COLLECTOR_API_KEY', 'COLLECTOR_SERIALS'].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Set ${missing.join(', ')}`);
  if (!env.COLLECTOR_API_URL.startsWith('https://') && env.COLLECTOR_ALLOW_HTTP !== 'true')
    throw new Error('COLLECTOR_API_URL must be https (set COLLECTOR_ALLOW_HTTP=true only for local testing)');
  const port = Number(env.COLLECTOR_PORT ?? 8081);
  createCollector({
    apiUrl: env.COLLECTOR_API_URL,
    tenant: env.COLLECTOR_TENANT,
    apiKey: env.COLLECTOR_API_KEY,
    serials: env.COLLECTOR_SERIALS.split(',').map((s) => s.trim()),
  }).listen(port, env.COLLECTOR_HOST ?? '0.0.0.0', () => console.info(`Listening for terminals on port ${port}`));
}

module.exports = { createCollector };
if (require.main === module) main();

import type { RedisOptions } from 'ioredis';

const DEFAULT_PORT = 6379;
const DECIMAL = 10;

/**
 * Connection options from a Redis URL, shared by the cache client and the job queue so both read it the same way:
 * `rediss://` turns on TLS (with certificate checking and the host name for SNI), a bare trailing slash means the
 * default database, and a database that is not a whole number is refused instead of silently becoming `NaN`.
 */
export function redisConnectionOptions(url: string): RedisOptions {
  const parsed = new URL(url);
  if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:')
    throw new Error(`Redis URL must start with redis:// or rediss://`);
  const path = parsed.pathname.replace(/^\//, '');
  let db: number | undefined;
  if (path !== '') {
    if (!/^\d+$/.test(path))
      throw new Error(`Redis database "${path}" is not a whole number`);
    db = parseInt(path, DECIMAL);
  }
  return {
    host: parsed.hostname,
    port: parsed.port ? parseInt(parsed.port, DECIMAL) : DEFAULT_PORT,
    username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    db,
    ...(parsed.protocol === 'rediss:' && {
      tls: { servername: parsed.hostname },
    }),
  };
}

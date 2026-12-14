import { redisConnectionOptions } from './redis-options';

describe('redisConnectionOptions', () => {
  it('reads host, port, credentials and database', () => {
    expect(redisConnectionOptions('redis://u:p%40ss@cache:6380/2')).toEqual({
      host: 'cache',
      port: 6380,
      username: 'u',
      password: 'p@ss',
      db: 2,
    });
  });
  it('treats a bare trailing slash as the default database', () => {
    expect(redisConnectionOptions('redis://cache:6379/').db).toBeUndefined();
    expect(redisConnectionOptions('redis://cache').port).toBe(6379);
  });
  it('turns on TLS for rediss://', () => {
    expect(redisConnectionOptions('rediss://cache:6379').tls).toEqual({
      servername: 'cache',
    });
  });
  it('refuses a database that is not a number and a non-redis scheme', () => {
    expect(() => redisConnectionOptions('redis://cache/abc')).toThrow();
    expect(() => redisConnectionOptions('http://cache')).toThrow();
  });
});

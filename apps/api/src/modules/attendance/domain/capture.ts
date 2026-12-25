import { createHmac, timingSafeEqual } from 'node:crypto';
import { BlockList, isIP } from 'node:net';

/** An address or CIDR range as typed, e.g. `10.0.0.0/24`. */
export function isAddressRule(rule: string): boolean {
  const [address, prefix, ...rest] = rule.split('/');
  const family = isIP(address);
  if (!family || rest.length) return false;
  if (prefix === undefined) return true;
  const bits = Number(prefix);
  return /^\d+$/.test(prefix) && bits <= (family === 4 ? 32 : 128);
}

/** Whether an address is on the list; an empty list allows any. */
export function addressAllowed(address: string, rules: string[]): boolean {
  if (!rules.length) return true;
  // A dual-stack server reports IPv4 callers as ::ffff:a.b.c.d.
  const plain = address.replace(/^::ffff:(?=\d+\.)/, '');
  const family = isIP(plain);
  if (!family) return false;
  const list = new BlockList();
  for (const rule of rules) {
    const [net, prefix] = rule.split('/');
    const type = isIP(net) === 4 ? 'ipv4' : 'ipv6';
    if (prefix === undefined) list.addAddress(net, type);
    else list.addSubnet(net, Number(prefix), type);
  }
  return list.check(plain, family === 4 ? 'ipv4' : 'ipv6');
}

type Point = { latitude: number; longitude: number };
const EARTH_METRES = 6_371_000;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function distanceMetres(a: Point, b: Point): number {
  const dLat = radians(b.latitude - a.latitude);
  const dLng = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_METRES * Math.asin(Math.sqrt(h));
}

/** The punch code of one time step. */
export function punchCode(secret: string, step: number): string {
  return createHmac('sha256', secret)
    .update(String(step))
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
}

/** The code on screen now, or the one just replaced, so typing it is not a race. */
export function codeMatches(
  given: string,
  secret: string,
  at: number,
  seconds: number,
): boolean {
  const step = Math.floor(at / (seconds * 1000));
  const wanted = Buffer.from(given.trim().toUpperCase());
  return [step, step - 1].some((s) => {
    const code = Buffer.from(punchCode(secret, s));
    return code.length === wanted.length && timingSafeEqual(code, wanted);
  });
}

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/** Ports a mail server normally listens on. A tenant cannot aim the worker at an arbitrary service port. */
export const ALLOWED_SMTP_PORTS: readonly number[] = [25, 465, 587, 2525];

const V4_BLOCKED: ReadonlyArray<readonly [number, number, number]> = [
  // [first octet, second octet min, second octet max]; 0 means "any" via the range 0..255
  [0, 0, 255], // "this" network
  [10, 0, 255], // private
  [100, 64, 127], // carrier-grade NAT
  [127, 0, 255], // loopback
  [169, 254, 254], // link-local, including cloud metadata
  [172, 16, 31], // private
  [192, 168, 168], // private
  [198, 18, 19], // benchmarking
  [224, 0, 255], // multicast
  [240, 0, 255], // reserved and broadcast
];

/** Whether an IP address is on a private, loopback, link-local, multicast or otherwise internal range. */
export function isBlockedAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split('.').map(Number);
    return V4_BLOCKED.some(
      ([first, lo, hi]) => a === first && b >= lo && b <= hi,
    );
  }
  if (version === 6) {
    const lower = address.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
    if (mapped) return isBlockedAddress(mapped[1]);
    // Anything else starting "::" (including a mapped address written in hex) or a NAT64 wrapper is refused.
    return (
      lower.startsWith('::') ||
      lower.startsWith('64:ff9b:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      /^fe[89ab]/.test(lower) ||
      lower.startsWith('ff')
    );
  }
  return true;
}

export class SmtpHostError extends Error {}

/**
 * Resolves a tenant-supplied SMTP host and returns an address the worker may connect to. Every address the name
 * resolves to must be public; the caller connects to the returned address, not the name, so the name cannot resolve
 * somewhere else between this check and the connection.
 */
export async function resolvePublicSmtpHost(
  host: string,
  allowPrivate = false,
): Promise<string> {
  const records = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true }).catch(() => {
        throw new SmtpHostError(`The mail server "${host}" cannot be found`);
      });
  if (!records.length)
    throw new SmtpHostError(`The mail server "${host}" cannot be found`);
  if (!allowPrivate && records.some((r) => isBlockedAddress(r.address)))
    throw new SmtpHostError(
      `The mail server "${host}" is on a private or internal network`,
    );
  return records[0].address;
}

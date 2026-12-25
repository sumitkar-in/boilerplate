import { createHmac } from 'node:crypto';
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { resolvePublicSmtpHost, SmtpHostError } from './smtp-host-guard';

/** A refusal or failure whose message is safe to show the tenant. */
export class WebhookError extends Error {}

/** `t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`, so a receiver can check origin and age. */
export function signature(secret: string, at: number, body: string): string {
  const mac = createHmac('sha256', secret).update(`${at}.${body}`);
  return `t=${at},v1=${mac.digest('hex')}`;
}

/** The URL if a tenant may use it, and the checked address to connect to. */
export async function checkWebhookUrl(url: string, allowPrivate: boolean) {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    throw new WebhookError('Enter a full web address');
  }
  const protocols = allowPrivate ? ['https:', 'http:'] : ['https:'];
  if (!protocols.includes(target.protocol))
    throw new WebhookError('The address must start with https://');
  if (target.username || target.password)
    throw new WebhookError(
      'The address must not carry a user name or password',
    );
  try {
    const host = target.hostname.replace(/^\[|\]$/g, '');
    return {
      target,
      address: await resolvePublicSmtpHost(host, allowPrivate),
    };
  } catch (e) {
    if (e instanceof SmtpHostError)
      throw new WebhookError(
        'The address cannot be found or is on a private network',
      );
    throw e;
  }
}

/**
 * Posts once. The connection goes to the address that was checked, so the name cannot point elsewhere in between.
 * Redirects are not followed and the answer's body is never read.
 */
export async function postWebhook(
  url: string,
  headers: Record<string, string>,
  body: string,
  options: { allowPrivate: boolean; timeoutMs: number },
): Promise<void> {
  const { target, address } = await checkWebhookUrl(url, options.allowPrivate);
  const family = isIP(address);
  const lookup: LookupFunction = (_host, opts, callback) =>
    opts.all
      ? callback(null, [{ address, family }])
      : callback(null, address, family);
  const client = target.protocol === 'https:' ? https : http;
  const status = await new Promise<number>((resolve, reject) => {
    const request = client.request(
      target,
      {
        method: 'POST',
        headers: {
          ...headers,
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body),
        },
        lookup,
        agent: false,
        signal: AbortSignal.timeout(options.timeoutMs),
      },
      (response) => {
        response.destroy();
        resolve(response.statusCode ?? 0);
      },
    );
    request.on('error', (e) =>
      reject(
        new WebhookError(
          e.name === 'AbortError' ? 'No answer in time' : 'Could not connect',
        ),
      ),
    );
    request.end(body);
  });
  if (status < 200 || status > 299)
    throw new WebhookError(`The address answered with status ${status}`);
}

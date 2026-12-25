import { createHmac, randomUUID } from 'node:crypto';
import type { AiConfig } from '../config';

/** A request to the AI service, signed so that only this API can ask it (see apps/ai/README.md). */
export function signedAiFetch(
  ai: AiConfig,
  path: string,
  payload: unknown,
  timeoutMs: number,
) {
  const method = payload === undefined ? 'GET' : 'POST';
  const body = payload === undefined ? '' : JSON.stringify(payload);
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = createHmac('sha256', Buffer.from(ai.signingKey, 'hex'))
    .update(['knowledge-v1', method, path, timestamp, nonce, body].join('\n'))
    .digest('hex');
  return fetch(ai.serviceUrl + path, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'Content-Type': 'application/json',
      'X-AI-Time': timestamp,
      'X-AI-Nonce': nonce,
      'X-AI-Signature': signature,
    },
    body: body || undefined,
  });
}

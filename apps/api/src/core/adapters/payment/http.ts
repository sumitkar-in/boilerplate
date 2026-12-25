import { GatewayError } from './payment.port';

/** One request to a provider. The address comes from server configuration, never from a tenant. */
export async function call(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new GatewayError('The payment provider did not answer', true);
  }
  const body = (await response.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!response.ok)
    throw new GatewayError(
      `The payment provider refused the request (${response.status})`,
      response.status >= 500,
    );
  if (!body)
    throw new GatewayError(
      'The payment provider sent no readable answer',
      true,
    );
  return body;
}

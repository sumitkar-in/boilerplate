import { createHmac } from 'node:crypto';
import { checkWebhookUrl, signature } from './webhook-sender';

describe('webhook sender', () => {
  it('signs the time and body together', () => {
    const mac = createHmac('sha256', 's').update('100.{}').digest('hex');
    expect(signature('s', 100, '{}')).toBe(`t=100,v1=${mac}`);
  });

  it.each([
    'http://example.com/hook',
    'https://user:pass@example.com/hook',
    'https://127.0.0.1/hook',
    'https://169.254.169.254/latest',
    'https://10.0.0.5/hook',
    'https://[::1]/hook',
    'https://[::ffff:127.0.0.1]/hook',
    'https://2130706433/hook',
    'ftp://example.com',
    'not a url',
  ])('refuses %s', async (url) => {
    await expect(checkWebhookUrl(url, false)).rejects.toThrow();
  });

  it('accepts a public address', async () => {
    await expect(
      checkWebhookUrl('https://93.184.216.34/hook', false),
    ).resolves.toMatchObject({ address: '93.184.216.34' });
  });
});

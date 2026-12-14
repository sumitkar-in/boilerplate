import { isBlockedAddress, resolvePublicSmtpHost } from './smtp-host-guard';

describe('isBlockedAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    '::',
    'fd00::1',
    'fe80::1',
    '::ffff:10.0.0.1',
    'not-an-ip',
  ])('blocks %s', (a) => expect(isBlockedAddress(a)).toBe(true));

  it.each(['8.8.8.8', '172.32.0.1', '192.169.0.1', '2606:4700:4700::1111'])(
    'allows %s',
    (a) => expect(isBlockedAddress(a)).toBe(false),
  );
});

describe('resolvePublicSmtpHost', () => {
  it('refuses a literal private address and returns a public one', async () => {
    await expect(resolvePublicSmtpHost('10.0.0.5')).rejects.toThrow(/private/);
    await expect(resolvePublicSmtpHost('8.8.8.8')).resolves.toBe('8.8.8.8');
  });
  it('allows a private address only when explicitly permitted', async () => {
    await expect(resolvePublicSmtpHost('127.0.0.1', true)).resolves.toBe(
      '127.0.0.1',
    );
  });
});

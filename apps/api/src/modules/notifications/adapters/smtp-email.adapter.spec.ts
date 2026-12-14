import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { SmtpEmailAdapter } from './smtp-email.adapter';

/** A tiny SMTP server that accepts one message and records what it was given. */
function fakeSmtp() {
  const seen = { auth: '', from: '', to: '', data: '' };
  const server: Server = createServer((socket) => {
    let inData = false;
    socket.write('220 test ESMTP\r\n');
    socket.on('data', (chunk) => {
      for (const line of chunk.toString().split('\r\n').filter(Boolean)) {
        if (inData) {
          if (line === '.') {
            inData = false;
            socket.write('250 queued\r\n');
          } else seen.data += line + '\n';
        } else if (/^EHLO/i.test(line))
          socket.write('250-test\r\n250 AUTH PLAIN\r\n');
        else if (/^AUTH PLAIN/i.test(line)) {
          seen.auth = Buffer.from(line.split(' ')[2], 'base64').toString();
          socket.write('235 ok\r\n');
        } else if (/^MAIL FROM/i.test(line)) {
          seen.from = line;
          socket.write('250 ok\r\n');
        } else if (/^RCPT TO/i.test(line)) {
          seen.to = line;
          socket.write('250 ok\r\n');
        } else if (/^DATA/i.test(line)) {
          inData = true;
          socket.write('354 go\r\n');
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  return { server, seen };
}

describe('SmtpEmailAdapter', () => {
  let server: Server;
  let seen: ReturnType<typeof fakeSmtp>['seen'];
  let port: number;

  beforeAll(async () => {
    ({ server, seen } = fakeSmtp());
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const settings = () => ({
    host: '127.0.0.1',
    port,
    secure: false,
    username: 'mailer',
    password: 'secret',
    fromEmail: 'billing@acme.test',
    fromName: 'Acme Billing',
    allowPlain: true,
    allowPrivateHosts: true,
  });

  it('delivers through the tenant server with its credentials and sender', async () => {
    const result = await new SmtpEmailAdapter(settings()).send({
      to: 'client@example.com',
      subject: 'Invoice 7',
      text: 'Hello',
    });
    expect(result.via).toBe('tenant-smtp');
    expect(seen.auth).toBe('\0mailer\0secret');
    expect(seen.from).toContain('billing@acme.test');
    expect(seen.to).toContain('client@example.com');
    expect(seen.data).toContain('Subject: Invoice 7');
    expect(seen.data).toContain('Acme Billing');
  });

  it('refuses a private host unless the platform allows it', async () => {
    await expect(
      new SmtpEmailAdapter({ ...settings(), allowPrivateHosts: false }).send({
        to: 'a@b.co',
        subject: 's',
        text: 't',
      }),
    ).rejects.toThrow(/private or internal/);
  });

  it('requires TLS on a plain connection unless plain is allowed', async () => {
    await expect(
      new SmtpEmailAdapter({ ...settings(), allowPlain: false }).send({
        to: 'a@b.co',
        subject: 's',
        text: 't',
      }),
    ).rejects.toThrow();
  });
});

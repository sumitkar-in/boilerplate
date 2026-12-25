import type { NotificationChannelAdapter } from './channel';
import { ChannelRegistry } from './channel.registry';

const email: NotificationChannelAdapter = {
  channel: 'email',
  send: () => Promise.resolve({ via: 'test' }),
};

describe('ChannelRegistry', () => {
  const registry = new ChannelRegistry([email]);

  it('gives the adapter registered for a channel', () => {
    expect(registry.get('email')).toBe(email);
  });

  it('refuses a channel that has no adapter', () => {
    expect(() => registry.get('whatsapp')).toThrow(
      'Sending by whatsapp is not available',
    );
  });
});

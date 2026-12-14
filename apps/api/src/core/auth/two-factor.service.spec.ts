import { randomBytes } from 'node:crypto';
import { generateSecret, generateSync } from 'otplib';
import { SeedCipher } from '../config/mfa-keys';
import { TwoFactorService } from './two-factor.service';

describe('MFA protection', () => {
  const first = randomBytes(32);
  const second = randomBytes(32);
  const old = new SeedCipher(new Map([['old', first]]));
  const rolling = new SeedCipher(
    new Map([
      ['new', second],
      ['old', first],
    ]),
  );
  const current = new SeedCipher(new Map([['new', second]]));
  const secret = generateSecret();
  it('binds encrypted seeds to the user and authenticates ciphertext', () => {
    const sealed = old.seal('one', secret);
    expect(sealed).not.toContain(secret);
    expect(old.seal('one', secret)).not.toEqual(sealed);
    expect(() => old.open('two', sealed)).toThrow();
    expect(() => old.open('one', sealed.slice(0, -3) + 'xyz')).toThrow();
  });
  it('reads old keys during rotation and writes only the new version', () => {
    const sealed = old.seal('one', secret);
    const updated = rolling.seal('one', rolling.open('one', sealed));
    expect(current.open('one', updated)).toBe(secret);
    expect(() => current.open('one', sealed)).toThrow();
  });
  it('requires the active factor before starting replacement', async () => {
    const service = new TwoFactorService({} as never, {} as never);
    const user = {
      id: 'one',
      twoFactorEnabled: true,
      twoFactorSecret: new SeedCipher().seal('one', secret),
    } as never;
    await expect(service.setup(user)).rejects.toThrow('current authenticator');
    expect(await service.verifyLoginCode(user, generateSync({ secret }))).toBe(
      true,
    );
  });
});

describe('Pending factor lifecycle', () => {
  const id = 'one';
  const user = { id, twoFactorEnabled: false, twoFactorSecret: null } as never;
  const pendingService = (pending: unknown[]) =>
    new TwoFactorService(
      {
        select: () => ({
          from: () => ({ where: () => Promise.resolve(pending) }),
        }),
      } as never,
      {} as never,
    );
  it('rejects confirmation without a live pending enrollment', async () => {
    await expect(
      pendingService([]).confirmEnable(user, '123456'),
    ).rejects.toThrow('Start a new enrollment');
  });
  it('rejects invalid codes before changing the active seed', async () => {
    const ciphertext = new SeedCipher().seal(id, generateSecret());
    await expect(
      pendingService([{ ciphertext }]).confirmEnable(user, 'wrong'),
    ).rejects.toThrow('Invalid code');
  });
  it('rejects unexpected seed formats during login', () => {
    expect(() => new SeedCipher().open(id, generateSecret())).toThrow();
  });
});

import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, isNull, isNotNull, gt, sql } from 'drizzle-orm';
import { appConfig, type AppConfig } from '../config';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { SeedCipher } from '../config/mfa-keys';
import {
  users,
  enrollments,
  factorChanges,
  twoFactorBackupCodes,
} from '../database/schema/core-schema';
import type { UserRecord } from '../users/users.service';
import {
  buildOtpauthUrl,
  generateBackupCodes,
  generateQrCodeDataUrl,
  generateTotpSecret,
  hashBackupCode,
  verifyBackupCode,
  verifyTotpCode,
} from './two-factor.util';

@Injectable()
export class TwoFactorService {
  constructor(
    @Inject(CORE_DB) private readonly db: CoreDb,
    @Inject(appConfig.KEY) private readonly app: AppConfig,
  ) {}

  private readonly cipher = new SeedCipher();

  // Run after the core migration and before serving requests. A missing old key
  // fails startup rather than silently replacing an existing authenticator.
  async onModuleInit() {
    await this.db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: users.id, value: users.twoFactorSecret })
        .from(users)
        .where(isNotNull(users.twoFactorSecret))
        .orderBy(users.id)
        .for('update');
      for (const { id, value } of rows) {
        if (!value) throw new Error('Invalid stored MFA seed');
        const plain = /^[A-Z2-7]+=*$/.test(value)
          ? value
          : this.cipher.open(id, value);
        if (!value.startsWith(this.cipher.prefix)) {
          await tx
            .update(users)
            .set({ twoFactorSecret: this.cipher.seal(id, plain) })
            .where(eq(users.id, id));
        }
      }
      await tx
        .delete(enrollments)
        .where(sql`${enrollments.expiresAt} <= now()`);
    });
  }

  async setup(
    user: UserRecord,
    currentCode?: string,
  ): Promise<{ secret: string; otpauthUrl: string; qrCodeDataUrl: string }> {
    const secret = generateTotpSecret();
    if (
      user.twoFactorEnabled &&
      (!currentCode ||
        !user.twoFactorSecret ||
        !verifyTotpCode(
          this.cipher.open(user.id, user.twoFactorSecret),
          currentCode,
        ))
    ) {
      throw new UnauthorizedException(
        'Confirm your current authenticator before replacing it',
      );
    }
    const ciphertext = this.cipher.seal(user.id, secret);
    const expiresAt = sql`now() + interval '10 minutes'`;
    await this.db.transaction(async (tx) => {
      const [active] = await tx
        .select()
        .from(users)
        .where(eq(users.id, user.id))
        .for('update');
      if (
        !active ||
        active.twoFactorSecret !== user.twoFactorSecret ||
        active.twoFactorEnabled !== user.twoFactorEnabled
      )
        throw new UnauthorizedException('Factor changed, restart enrollment');
      await tx
        .insert(enrollments)
        .values({ userId: user.id, ciphertext, expiresAt })
        .onConflictDoUpdate({
          target: enrollments.userId,
          set: { ciphertext, expiresAt },
        });
    });
    const otpauthUrl = buildOtpauthUrl(user.email, secret, this.app.name);
    const qrCodeDataUrl = await generateQrCodeDataUrl(otpauthUrl);
    return { secret, otpauthUrl, qrCodeDataUrl };
  }

  async confirmEnable(
    user: UserRecord,
    code: string,
  ): Promise<{ backupCodes: string[] }> {
    const [pending] = await this.db
      .select()
      .from(enrollments)
      .where(
        and(
          eq(enrollments.userId, user.id),
          gt(enrollments.expiresAt, sql`now()`),
        ),
      );
    if (!pending) throw new BadRequestException('Start a new enrollment');
    if (!verifyTotpCode(this.cipher.open(user.id, pending.ciphertext), code))
      throw new UnauthorizedException('Invalid code');

    const plainCodes = generateBackupCodes();
    const rows = await Promise.all(
      plainCodes.map(async (plainCode) => ({
        userId: user.id,
        codeHash: await hashBackupCode(plainCode),
      })),
    );
    await this.db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for('update');
      const [claimed] = await tx
        .delete(enrollments)
        .where(
          and(
            eq(enrollments.userId, user.id),
            eq(enrollments.ciphertext, pending.ciphertext),
            gt(enrollments.expiresAt, sql`clock_timestamp()`),
          ),
        )
        .returning();
      if (!claimed)
        throw new BadRequestException('Enrollment expired or changed');
      await tx
        .update(users)
        .set({
          twoFactorEnabled: true,
          twoFactorSecret: claimed.ciphertext,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
      await tx
        .delete(twoFactorBackupCodes)
        .where(eq(twoFactorBackupCodes.userId, user.id));
      await tx.insert(twoFactorBackupCodes).values(rows);
      if (user.twoFactorEnabled) {
        const changedAt = new Date();
        await tx
          .insert(factorChanges)
          .values({ userId: user.id, changedAt })
          .onConflictDoUpdate({
            target: factorChanges.userId,
            set: { changedAt },
          });
      }
    });

    return { backupCodes: plainCodes };
  }

  async lastReplacement(userId: string) {
    const [notice] = await this.db
      .select()
      .from(factorChanges)
      .where(eq(factorChanges.userId, userId));
    return notice?.changedAt;
  }

  async disable(user: UserRecord): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          twoFactorEnabled: false,
          twoFactorSecret: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
      await tx.delete(enrollments).where(eq(enrollments.userId, user.id));
      await tx
        .delete(twoFactorBackupCodes)
        .where(eq(twoFactorBackupCodes.userId, user.id));
    });
  }

  async verifyLoginCode(user: UserRecord, code: string): Promise<boolean> {
    if (
      user.twoFactorSecret &&
      verifyTotpCode(this.cipher.open(user.id, user.twoFactorSecret), code)
    ) {
      return true;
    }
    return this.tryConsumeBackupCode(user.id, code);
  }

  private async tryConsumeBackupCode(
    userId: string,
    code: string,
  ): Promise<boolean> {
    const candidates = await this.db
      .select()
      .from(twoFactorBackupCodes)
      .where(
        and(
          eq(twoFactorBackupCodes.userId, userId),
          isNull(twoFactorBackupCodes.usedAt),
        ),
      );

    for (const candidate of candidates) {
      if (await verifyBackupCode(code, candidate.codeHash)) {
        const [used] = await this.db
          .update(twoFactorBackupCodes)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(twoFactorBackupCodes.id, candidate.id),
              isNull(twoFactorBackupCodes.usedAt),
            ),
          )
          .returning({ id: twoFactorBackupCodes.id });
        return Boolean(used);
      }
    }
    return false;
  }
}

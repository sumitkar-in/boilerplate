import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService, type ConfigType } from '@nestjs/config';
import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  PAYMENT_GATEWAYS,
  type GatewayAccount,
  type GatewayProvider,
  type PaymentGateways,
} from '../../core/adapters/payment/payment.port';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { SecretCipher } from '../../core/common/crypto/secret-cipher';
import { mfaKeyMaterial } from '../../core/config/mfa-keys';
import type { paymentConfig } from '../../core/config/payment.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { GatewayAccountDto } from './dto/payment.dto';
import { retailGatewayAccount, retailPaymentLink } from './entities/payment';
import { retailPaymentMode } from './entities/retail';

/** A tenant's keys with the payment providers. The secret is sealed, and never read back out to a client. */
@Injectable()
export class GatewayAccountsService {
  private readonly cipher: SecretCipher;

  constructor(
    private readonly tenantDb: TenantDbService,
    @Inject(PAYMENT_GATEWAYS) private readonly gateways: PaymentGateways,
    config: ConfigService,
  ) {
    const c = config.getOrThrow<ConfigType<typeof paymentConfig>>('payment');
    this.cipher = new SecretCipher('PAYMENT_SECRET_KEYS', c.secretKeys, [
      process.env.JWT_SECRET,
      process.env.AI_SIGNING_KEY,
      ...mfaKeyMaterial(),
    ]);
  }

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      providers: Object.keys(this.gateways),
      accounts: (await db.select().from(retailGatewayAccount)).map((a) => ({
        provider: a.provider,
        isLive: a.isLive,
        keyId: a.keyId,
        merchantId: a.merchantId,
        modeId: a.modeId,
        isActive: a.isActive,
        hasSecret: true,
      })),
    }));
  }

  async save(tenant: TenantContext, dto: GatewayAccountDto) {
    if (!this.gateways[dto.provider])
      throw new BadRequestException('That provider is not available');
    if (dto.provider === 'payu' && !dto.merchantId)
      throw new BadRequestException('PayU needs a merchant id');
    if (dto.secret && !this.cipher.configured)
      throw new BadRequestException(
        'Saving a provider key needs PAYMENT_SECRET_KEYS to be set on the server',
      );
    const { secret, ...fields } = dto;
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [mode] = await tx
          .select()
          .from(retailPaymentMode)
          .where(eq(retailPaymentMode.id, dto.modeId));
        assertFound(mode, 'Payment mode');
        if (mode.kind === 'cash' || mode.kind === 'exchange')
          throw new BadRequestException(
            'Provider money cannot land in a cash drawer: choose another mode',
          );
        if (
          dto.provider === 'razorpay' &&
          dto.keyId.startsWith('rzp_') &&
          dto.keyId.startsWith('rzp_live_') !== dto.isLive
        )
          throw new BadRequestException(
            'The key and the live setting do not agree',
          );
        const [prior] = await tx
          .select()
          .from(retailGatewayAccount)
          .where(eq(retailGatewayAccount.provider, dto.provider));
        if (
          prior &&
          (prior.keyId !== dto.keyId || prior.isLive !== dto.isLive)
        ) {
          const [open] = await tx
            .select({ id: retailPaymentLink.id })
            .from(retailPaymentLink)
            .where(
              and(
                eq(retailPaymentLink.provider, dto.provider),
                inArray(retailPaymentLink.status, [
                  'creating',
                  'unknown',
                  'pending',
                  'paid',
                ]),
              ),
            )
            .limit(1);
          if (open)
            throw new ConflictException(
              'Links made with these keys are still open: check or wait for them first',
            );
        }
        const secretSealed = secret
          ? this.cipher.seal(tenant.tenantId, secret)
          : prior?.secretSealed;
        if (!secretSealed)
          throw new BadRequestException('Enter the secret key');
        // Only one provider takes new links.
        if (dto.isActive)
          await tx.update(retailGatewayAccount).set({ isActive: false });
        const row = { ...fields, secretSealed, updatedAt: new Date() };
        await tx.insert(retailGatewayAccount).values(row).onConflictDoUpdate({
          target: retailGatewayAccount.provider,
          set: row,
        });
      }),
    );
    return this.list(tenant);
  }

  /** The account to use: the active one, or the one a link was made with. */
  async open(
    db: NodePgDatabase,
    tenant: TenantContext,
    provider?: GatewayProvider,
  ) {
    const [row] = await db
      .select()
      .from(retailGatewayAccount)
      .where(
        provider
          ? eq(retailGatewayAccount.provider, provider)
          : eq(retailGatewayAccount.isActive, true),
      );
    const gateway = row && this.gateways[row.provider];
    if (!row || !gateway)
      throw new ConflictException('Set up a payment provider first');
    const account: GatewayAccount = {
      tenantId: tenant.tenantId,
      isLive: row.isLive,
      keyId: row.keyId,
      secret: this.cipher.open(tenant.tenantId, row.secretSealed),
      merchantId: row.merchantId ?? undefined,
    };
    return { gateway, account, provider: row.provider, modeId: row.modeId };
  }
}

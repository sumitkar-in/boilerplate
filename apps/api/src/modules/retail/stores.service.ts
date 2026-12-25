import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { SecretCipher } from '../../core/common/crypto/secret-cipher';
import { mailConfig } from '../../core/config/mail.config';
import { mfaKeyMaterial } from '../../core/config/mfa-keys';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantsService } from '../../core/tenants/tenants.service';
import {
  isSetupPing,
  readOrder,
  SIGNATURE_HEADER,
  signedBy,
  StoreOrderError,
  type StoreOrder,
  type StoreProvider,
} from './domain/store-order';
import type { CreateStoreDto, UpdateStoreDto } from './dto/store.dto';
import { retailPaymentMode } from './entities/retail';
import { retailStoreConnection, retailStoreOrder } from './entities/store';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One answer for every way a delivery can be wrong, so the address tells a stranger nothing. */
const refused = () => new UnauthorizedException('Delivery not accepted');

@Injectable()
export class StoresService {
  private readonly cipher: SecretCipher;

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly tenants: TenantsService,
    private readonly features: FeatureFlagsService,
    @Inject(mailConfig.KEY) mail: ConfigType<typeof mailConfig>,
  ) {
    // The server's sealing keys; the purpose keeps a shop secret from opening anything else.
    this.cipher = new SecretCipher('store-hook', mail.smtpSecretKeys, [
      process.env.JWT_SECRET,
      process.env.AI_SIGNING_KEY,
      ...mfaKeyMaterial(),
    ]);
  }

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      // The address each shop is told to deliver to, below the API's own.
      path: `/retail/store-hooks/${tenant.tenantSlug}`,
      rows: await db
        .select({
          id: retailStoreConnection.id,
          provider: retailStoreConnection.provider,
          name: retailStoreConnection.name,
          isActive: retailStoreConnection.isActive,
          modeId: retailStoreConnection.modeId,
          branchId: retailStoreConnection.branchId,
          warehouseId: retailStoreConnection.warehouseId,
          shippingItemId: retailStoreConnection.shippingItemId,
        })
        .from(retailStoreConnection)
        .orderBy(retailStoreConnection.name),
    }));
  }

  async create(tenant: TenantContext, dto: CreateStoreDto) {
    this.assertCanSeal();
    const { secret, ...fields } = dto;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.assertMode(db, dto.modeId);
      const [row] = await db
        .insert(retailStoreConnection)
        .values({
          ...fields,
          secretEnc: this.cipher.seal(tenant.tenantId, secret),
        })
        .returning({ id: retailStoreConnection.id });
      return row;
    });
  }

  async update(tenant: TenantContext, id: string, dto: UpdateStoreDto) {
    const { secret, ...fields } = dto;
    if (secret) this.assertCanSeal();
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      if (dto.modeId) await this.assertMode(db, dto.modeId);
      // A field left out arrives as undefined.
      const changes = Object.fromEntries(
        Object.entries({
          ...fields,
          secretEnc: secret
            ? this.cipher.seal(tenant.tenantId, secret)
            : undefined,
        }).filter(([, v]) => v !== undefined),
      );
      if (Object.keys(changes).length === 0)
        throw new BadRequestException('Nothing to change');
      const [row] = await db
        .update(retailStoreConnection)
        .set(changes)
        .where(eq(retailStoreConnection.id, id))
        .returning({ id: retailStoreConnection.id });
      return assertFound(row, 'Shop');
    });
  }

  private assertCanSeal() {
    if (!this.cipher.configured)
      throw new BadRequestException(
        'Saving a shop secret needs a sealing key on the server',
      );
  }

  private async assertMode(db: NodePgDatabase, modeId: string) {
    const [mode] = await db
      .select()
      .from(retailPaymentMode)
      .where(eq(retailPaymentMode.id, modeId));
    assertFound(mode, 'Payment mode');
    if (mode.kind === 'cash' || mode.kind === 'exchange')
      throw new BadRequestException(
        'Online money cannot land in a cash drawer: choose another mode',
      );
  }

  /** A delivery from a shop: unauthenticated, so everything rests on the signature over the bytes received. */
  async receive(
    slug: string,
    connectionId: string,
    raw: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ) {
    const tenant = await this.activeTenant(slug);
    if (!UUID.test(connectionId)) throw refused();
    const [store] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(retailStoreConnection)
        .where(eq(retailStoreConnection.id, connectionId)),
    );
    if (!store?.isActive) throw refused();
    const provider = store.provider as StoreProvider;
    if (isSetupPing(provider, raw)) return { received: true };
    const signature = headers[SIGNATURE_HEADER[provider]];
    const secret = this.cipher.open(tenant.tenantId, store.secretEnc);
    if (typeof signature !== 'string' || !signedBy(raw, secret, signature))
      throw refused();
    const order = this.read(provider, raw);
    if (order) await this.keep(tenant, store.id, order);
    return { received: true };
  }

  private async activeTenant(slug: string): Promise<TenantContext> {
    const found = await this.tenants.findBySlug(slug).catch(() => null);
    if (
      !found ||
      found.status !== 'active' ||
      !(await this.features.isEnabled(found.id, 'retail'))
    )
      throw new NotFoundException();
    return {
      tenantId: found.id,
      tenantSlug: found.slug,
      schemaName: found.schemaName,
    } as TenantContext;
  }

  private read(provider: StoreProvider, raw: Buffer) {
    try {
      return readOrder(provider, JSON.parse(raw.toString()) as unknown);
    } catch (e) {
      if (e instanceof StoreOrderError || e instanceof SyntaxError)
        throw new BadRequestException('The delivery could not be read');
      throw e;
    }
  }

  /** One row per shop order. After billing the figures stay, and only a cancellation is taken in. */
  private async keep(
    tenant: TenantContext,
    connectionId: string,
    order: StoreOrder,
  ) {
    const t = retailStoreOrder;
    // Figures change only until billed, and only for a delivery no older than the one held.
    const newer = sql`${t.billId} IS NULL AND excluded.changed_at >= ${t.changedAt}`;
    const latest = (held: AnyPgColumn, sent: string) => {
      const next = sql`excluded.${sql.identifier(sent)}`;
      return sql`CASE WHEN ${newer} THEN ${next} WHEN ${t.billId} IS NULL THEN ${held} ELSE ${held} OR ${next} END`;
    };
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(retailStoreOrder)
        .values({ connectionId, ...order })
        .onConflictDoUpdate({
          target: [t.connectionId, t.externalId],
          set: {
            content: sql`CASE WHEN ${newer} THEN excluded.content ELSE ${t.content} END`,
            changedAt: sql`CASE WHEN ${newer} THEN excluded.changed_at ELSE ${t.changedAt} END`,
            // Until billed the newest delivery says where the order stands: a shop can cancel an unpaid order
            // and still take the money later. After billing, a cancellation or refund is never taken back.
            paid: latest(t.paid, 'paid'),
            cancelled: latest(t.cancelled, 'cancelled'),
            partRefunded: latest(t.partRefunded, 'part_refunded'),
            updatedAt: new Date(),
          },
        }),
    );
  }
}

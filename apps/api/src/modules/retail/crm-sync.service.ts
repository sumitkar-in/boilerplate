import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import { SecretCipher } from '../../core/common/crypto/secret-cipher';
import { hubspotSettings } from '../../core/config/hubspot.config';
import { mailConfig } from '../../core/config/mail.config';
import { mfaKeyMaterial } from '../../core/config/mfa-keys';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PartiesService } from '../accounting';
import { upsertBody, type CrmCustomer } from './domain/hubspot';
import type { SaveCrmSyncDto } from './dto/crm-sync.dto';
import { retailCrmSync } from './entities/crm-sync';

/** Sends customers to the company's HubSpot account, one way (ADR 0131). */
@Injectable()
export class CrmSyncService {
  private readonly cipher: SecretCipher;

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly parties: PartiesService,
    @Inject(mailConfig.KEY) mail: ConfigType<typeof mailConfig>,
  ) {
    this.cipher = new SecretCipher('crm-token', mail.smtpSecretKeys, [
      process.env.JWT_SECRET,
      process.env.AI_SIGNING_KEY,
      ...mfaKeyMaterial(),
    ]);
  }

  /** What may be shown: never the token. */
  async status(tenant: TenantContext) {
    const row = await this.row(tenant);
    return {
      connected: Boolean(row),
      isActive: row?.isActive ?? false,
      lastRunAt: row?.lastRunAt ?? null,
      lastSent: row?.lastSent ?? 0,
      lastError: row?.lastError ?? null,
    };
  }

  async save(tenant: TenantContext, dto: SaveCrmSyncDto) {
    if (dto.token && !this.cipher.configured)
      throw new BadRequestException(
        'Saving the token needs a sealing key on the server',
      );
    const row = await this.row(tenant);
    if (!row && !dto.token)
      throw new BadRequestException('Give the HubSpot token first');
    const changes = {
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      // A new token may be another account, which has nobody yet.
      ...(dto.token && {
        tokenEnc: this.cipher.seal(tenant.tenantId, dto.token),
        syncedThrough: null,
        lastError: null,
      }),
      updatedAt: new Date(),
    };
    await this.tenantDb.withTenantDb(tenant, (db) =>
      row
        ? db.update(retailCrmSync).set(changes)
        : db
            .insert(retailCrmSync)
            .values({ ...changes, tokenEnc: changes.tokenEnc! }),
    );
    return this.status(tenant);
  }

  async assertOn(tenant: TenantContext) {
    if (!(await this.row(tenant))?.isActive)
      throw new NotFoundException('HubSpot is not connected and switched on');
  }

  /** Sends what changed since the last run that went through. A failure is recorded and everything is resent. */
  async run(tenant: TenantContext): Promise<number> {
    const row = await this.row(tenant);
    if (!row?.isActive) return 0;
    const started = await this.now(tenant);
    const { batchSize, overlapMs } = hubspotSettings();
    const since =
      row.syncedThrough && new Date(row.syncedThrough.getTime() - overlapMs);
    let sent = 0;
    let error: string | null = null;
    try {
      const token = this.cipher.open(tenant.tenantId, row.tokenEnc);
      let after: string | null = null;
      for (;;) {
        const page: Array<CrmCustomer & { id: string }> =
          await this.parties.customersChanged(tenant, since, after, batchSize);
        if (page.length === 0) break;
        sent += await this.send(token, page);
        after = page[page.length - 1].id;
      }
    } catch (e) {
      error = (e instanceof Error ? e.message : 'unknown error').slice(0, 500);
    }
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.update(retailCrmSync).set({
        lastRunAt: started,
        lastSent: sent,
        lastError: error,
        ...(error ? {} : { syncedThrough: started }),
      }),
    );
    return sent;
  }

  private async now(tenant: TenantContext) {
    const { rows } = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.execute<{ now: string }>(sql`SELECT now() AS now`),
    );
    return new Date(rows[0].now);
  }

  private async send(token: string, customers: CrmCustomer[]) {
    const { baseUrl, timeoutMs } = hubspotSettings();
    const body = upsertBody(customers);
    const res = await fetch(`${baseUrl}/crm/v3/objects/contacts/batch/upsert`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    // The reply names customers, so only its status is kept. 207 means some were refused.
    if (!res.ok || res.status === 207)
      throw new Error(`HubSpot answered ${res.status}`);
    return body.inputs.length;
  }

  private async row(tenant: TenantContext) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(retailCrmSync),
    );
    return row;
  }
}

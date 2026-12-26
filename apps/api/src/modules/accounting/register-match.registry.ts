import { Injectable } from '@nestjs/common';
import type { ReceiptMatch } from '@boilerplate/contracts';
import type { TenantContext } from '../../core/tenants/tenant-context';

export type ReceiptMatchProvider = (
  tenant: Pick<TenantContext, 'tenantId' | 'schemaName'>,
  voucherIds: readonly string[],
) => Promise<ReadonlyMap<string, ReceiptMatch>>;

/**
 * Whoever receives goods registers here how a purchase voucher matches its receipts (ADR 0090: modules
 * that depend on Accounting hand it what it needs, so Accounting never imports them).
 */
@Injectable()
export class ReceiptMatchRegistry {
  private provider?: ReceiptMatchProvider;

  register(provider: ReceiptMatchProvider) {
    this.provider = provider;
  }

  async matches(
    tenant: Parameters<ReceiptMatchProvider>[0],
    voucherIds: readonly string[],
  ): Promise<ReadonlyMap<string, ReceiptMatch>> {
    if (!this.provider || !voucherIds.length) return new Map();
    return this.provider(tenant, voucherIds);
  }
}

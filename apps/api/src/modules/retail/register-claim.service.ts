import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { retailRegisterSession } from './entities/register';
import { retailPaymentMode } from './entities/retail';
import { RetailSettingsService } from './settings.service';

/** Which drawer a cash movement belongs to. Called inside the transaction that records the movement. */
@Injectable()
export class RegisterClaimService {
  constructor(private readonly settings: RetailSettingsService) {}

  /** True when any of the modes is cash. */
  async hasCash(db: NodePgDatabase, modeIds: string[]): Promise<boolean> {
    if (modeIds.length === 0) return false;
    const rows = await db
      .select({ id: retailPaymentMode.id })
      .from(retailPaymentMode)
      .where(
        and(
          inArray(retailPaymentMode.id, modeIds),
          eq(retailPaymentMode.kind, 'cash'),
        ),
      );
    return rows.length > 0;
  }

  /**
   * The user's open drawer in this branch, share-locked so that it cannot be closed until the movement is saved.
   * Null when there is none and the shop does not insist on one.
   */
  async claim(
    db: NodePgDatabase,
    tenant: TenantContext,
    branchId: string | null | undefined,
    modeIds: string[],
  ): Promise<string | null> {
    if (!(await this.hasCash(db, modeIds))) return null;
    const [open] = await db
      .select({ id: retailRegisterSession.id })
      .from(retailRegisterSession)
      .where(
        and(
          eq(retailRegisterSession.openedBy, tenant.userId),
          isNull(retailRegisterSession.closedAt),
          sql`${retailRegisterSession.branchId} is not distinct from ${branchId ?? null}`,
        ),
      )
      .for('share');
    if (open) return open.id;
    if ((await this.settings.read(db)).requireRegister)
      throw new ConflictException(
        'Open your cash register before taking or giving cash',
      );
    return null;
  }
}

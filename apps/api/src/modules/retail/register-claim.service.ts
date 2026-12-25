import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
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
   * The user's open drawer, share-locked so that it cannot be closed until the movement is saved. A drawer opened
   * for a branch takes only that branch's cash. Null when there is none and the shop does not insist on one.
   */
  async claim(
    db: NodePgDatabase,
    tenant: TenantContext,
    branchId: string | null | undefined,
    modeIds: string[],
  ): Promise<string | null> {
    if (!(await this.hasCash(db, modeIds))) return null;
    const [open] = await db
      .select({
        id: retailRegisterSession.id,
        branchId: retailRegisterSession.branchId,
      })
      .from(retailRegisterSession)
      .where(
        and(
          eq(retailRegisterSession.openedBy, tenant.userId),
          isNull(retailRegisterSession.closedAt),
        ),
      )
      .for('share');
    if (open) {
      if (open.branchId && open.branchId !== branchId)
        throw new ConflictException(
          'Your cash register is open for another branch',
        );
      return open.id;
    }
    if ((await this.settings.read(db)).requireRegister)
      throw new ConflictException(
        'Open your cash register before taking or giving cash',
      );
    return null;
  }
}

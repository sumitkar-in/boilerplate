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
   * The user's open shift, share-locked so that it cannot be closed until the document is saved. Card and UPI
   * bills belong to it too; only cash is refused without one, or with one opened for another branch.
   */
  async claim(
    db: NodePgDatabase,
    tenant: TenantContext,
    branchId: string | null | undefined,
    modeIds: string[],
  ): Promise<string | null> {
    const cash = await this.hasCash(db, modeIds);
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
      if (!open.branchId || open.branchId === branchId) return open.id;
      if (cash)
        throw new ConflictException(
          'Your cash register is open for another branch',
        );
      return null;
    }
    if (cash && (await this.settings.read(db)).requireRegister)
      throw new ConflictException(
        'Open your cash register before taking or giving cash',
      );
    return null;
  }
}

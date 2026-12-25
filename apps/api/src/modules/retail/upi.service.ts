import { LegalEntitiesService } from '../../core/org';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { toDataURL } from 'qrcode';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { AccountingSettingsService } from '../accounting';
import { upiUri } from './domain/upi';
import type { UpiIntentDto } from './dto/payment.dto';
import { retailPaymentMode } from './entities/retail';

/** Builds the QR and deep link a customer pays from. No money is confirmed here: the cashier checks and records it. */
@Injectable()
export class UpiService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly accounting: AccountingSettingsService,
    private readonly companies: LegalEntitiesService,
  ) {}

  async intent(tenant: TenantContext, dto: UpiIntentDto) {
    if (BigInt(dto.amountMinor) <= 0n)
      throw new BadRequestException('Enter an amount');
    const { baseCurrency } = await this.accounting.get(tenant);
    if (baseCurrency !== 'INR')
      throw new ConflictException('UPI takes Indian rupees only');
    const mode = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(retailPaymentMode)
        .where(eq(retailPaymentMode.id, dto.modeId));
      return assertFound(row, 'Payment mode');
    });
    if (!mode.isActive || !mode.upiVpa || !mode.upiPayeeName)
      throw new ConflictException('Set a UPI ID on this payment mode first');
    // The UPI ID is the main company's: another company's sale must not be paid into it.
    if (await this.companies.forBranch(tenant, dto.branchId))
      throw new ConflictException('UPI is set up for the main company only');
    const reference = `UPI${randomBytes(8).toString('hex').toUpperCase()}`;
    const uri = upiUri({
      vpa: mode.upiVpa,
      payeeName: mode.upiPayeeName,
      amountMinor: dto.amountMinor,
      reference,
      note: `Payment to ${mode.upiPayeeName}`,
    });
    return {
      uri,
      qr: await toDataURL(uri, { margin: 1, width: 280 }),
      reference,
    };
  }
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { billAnswers } from './domain/bill-answers';
import type { CreateBillFieldDto } from './dto/bill-field.dto';
import { retailBillField } from './entities/bill-field';

/** The tenant's own questions on a bill. A field is switched off, never deleted: old bills keep their answers. */
@Injectable()
export class BillFieldsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(retailBillField).orderBy(asc(retailBillField.createdAt)),
    );
  }

  async create(tenant: TenantContext, dto: CreateBillFieldDto) {
    const options = [
      ...new Set((dto.options ?? []).map((o) => o.trim()).filter(Boolean)),
    ];
    if (dto.type === 'select' && !options.length)
      throw new BadRequestException('A list field needs at least one choice');
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(retailBillField)
        .values({ label: dto.label.trim(), type: dto.type, options })
        .returning(),
    );
    return row;
  }

  async setActive(tenant: TenantContext, id: string, isActive: boolean) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(retailBillField)
        .set({ isActive })
        .where(eq(retailBillField.id, id))
        .returning(),
    );
    assertFound(row, 'Field');
    return row;
  }

  /** What is kept on the bill for the answers sent with it. */
  async answers(tenant: TenantContext, given?: Record<string, unknown>) {
    if (!given || !Object.keys(given).length) return [];
    const fields = (await this.list(tenant)).filter((f) => f.isActive);
    const { answers, invalid } = billAnswers(fields, given);
    if (invalid.length)
      throw new BadRequestException(`Check these: ${invalid.join(', ')}`);
    return answers;
  }
}

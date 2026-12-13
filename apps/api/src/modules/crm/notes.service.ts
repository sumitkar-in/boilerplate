import { Injectable } from '@nestjs/common';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CrmCrudService } from './crm-crud.service';
import { crmNote } from './entities/note';

@Injectable()
export class NotesService extends CrmCrudService<typeof crmNote> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, crmNote, 'Note', {
      fields: {
        entityType: crmNote.entityType,
        entityId: crmNote.entityId,
        createdAt: crmNote.createdAt,
      },
      searchFields: ['body'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }

  protected override prepare(tenant: TenantContext, values: object) {
    return { ...values, createdBy: tenant.userId };
  }
}

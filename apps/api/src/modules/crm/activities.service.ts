import { Injectable } from '@nestjs/common';
import { CrmCrudService } from './crm-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { crmActivity } from './entities/activity';

@Injectable()
export class ActivitiesService extends CrmCrudService<typeof crmActivity> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, crmActivity, 'Activity', {
      fields: {
        subject: crmActivity.subject,
        type: crmActivity.type,
        dueAt: crmActivity.dueAt,
        done: crmActivity.done,
        entityType: crmActivity.entityType,
        entityId: crmActivity.entityId,
        createdAt: crmActivity.createdAt,
      },
      searchFields: ['subject'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }
}

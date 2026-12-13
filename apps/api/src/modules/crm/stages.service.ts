import { Injectable } from '@nestjs/common';
import { CrmCrudService } from './crm-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { crmStage } from './entities/stage';

@Injectable()
export class StagesService extends CrmCrudService<typeof crmStage> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, crmStage, 'Stage', {
      fields: {
        name: crmStage.name,
        position: crmStage.position,
        pipelineId: crmStage.pipelineId,
        createdAt: crmStage.createdAt,
      },
      searchFields: ['name'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }
}

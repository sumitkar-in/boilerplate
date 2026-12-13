import { Injectable } from '@nestjs/common';
import { CrmCrudService } from './crm-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { crmAccount } from './entities/account';

@Injectable()
export class AccountsService extends CrmCrudService<typeof crmAccount> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, crmAccount, 'Account', {
      fields: {
        name: crmAccount.name,
        industry: crmAccount.industry,
        email: crmAccount.email,
        createdAt: crmAccount.createdAt,
      },
      searchFields: ['name', 'email', 'industry'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }
}

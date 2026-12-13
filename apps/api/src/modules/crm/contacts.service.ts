import { Injectable } from '@nestjs/common';
import { CrmCrudService } from './crm-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { crmContact } from './entities/contact';

@Injectable()
export class ContactsService extends CrmCrudService<typeof crmContact> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, crmContact, 'Contact', {
      fields: {
        name: crmContact.name,
        email: crmContact.email,
        accountId: crmContact.accountId,
        createdAt: crmContact.createdAt,
      },
      searchFields: ['name', 'email', 'phone'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }
}

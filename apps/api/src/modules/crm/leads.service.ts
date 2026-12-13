import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  CRM_LEAD_CONVERTED_EVENT,
  type CrmLeadConvertedPayload,
} from '@boilerplate/contracts';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events/events.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assertTransition, WorkflowTransitionError } from '../../core/workflow';
import { CrmCrudService } from './crm-crud.service';
import { leadWorkflow } from './crm.workflows';
import { DealsService, dealToApi } from './deals.service';
import type { ConvertLeadDto } from './dto/convert-lead.dto';
import type { UpdateLeadDto } from './dto/update-lead.dto';
import { crmAccount } from './entities/account';
import { crmContact } from './entities/contact';
import { crmLead } from './entities/lead';

@Injectable()
export class LeadsService extends CrmCrudService<typeof crmLead> {
  constructor(
    tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly deals: DealsService,
  ) {
    super(tenantDb, crmLead, 'Lead', {
      fields: {
        name: crmLead.name,
        company: crmLead.company,
        email: crmLead.email,
        status: crmLead.status,
        source: crmLead.source,
        ownerId: crmLead.ownerId,
        createdAt: crmLead.createdAt,
      },
      searchFields: ['name', 'email', 'company'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }

  override async updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateLeadDto,
  ) {
    if (dto.status) {
      const current = await this.getRow(tenant, id);
      try {
        assertTransition(leadWorkflow, current.status as 'new', dto.status);
      } catch (e) {
        if (e instanceof WorkflowTransitionError)
          throw new BadRequestException(e.message);
        throw e;
      }
    }
    return super.updateFromDto(tenant, id, dto);
  }

  /**
   * Lead -> customer. One transaction creates the account (and contact, and optionally a deal), marks the
   * lead converted and writes `crm.lead.converted` to the outbox, so Accounting can create the party.
   */
  convert(tenant: TenantContext, id: string, dto: ConvertLeadDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [locked] = await tx
          .select()
          .from(crmLead)
          .where(eq(crmLead.id, id))
          .for('update');
        const lead = assertFound(locked, 'Lead');
        if (lead.status === 'converted')
          throw new ConflictException('Lead is already converted');
        if (lead.status === 'lost')
          throw new BadRequestException(
            'Reopen a lost lead before converting it',
          );

        const [account] = await tx
          .insert(crmAccount)
          .values({
            name: dto.accountName ?? (lead.company || lead.name),
            email: lead.email,
            phone: lead.phone,
          })
          .returning();
        const [contact] =
          dto.createContact === false
            ? [null]
            : await tx
                .insert(crmContact)
                .values({
                  name: lead.name,
                  email: lead.email,
                  phone: lead.phone,
                  accountId: account.id,
                })
                .returning();
        const deal = dto.deal
          ? await this.deals.insertInTx(tx, {
              ...dto.deal,
              accountId: account.id,
              contactId: contact?.id ?? null,
              leadId: lead.id,
              ownerId: lead.ownerId,
            })
          : null;

        const [converted] = await tx
          .update(crmLead)
          .set({
            status: 'converted',
            convertedAccountId: account.id,
            convertedContactId: contact?.id ?? null,
            convertedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(crmLead.id, id))
          .returning();

        const payload: CrmLeadConvertedPayload = {
          leadId: lead.id,
          accountId: account.id,
          contactId: contact?.id ?? null,
          dealId: deal?.id ?? null,
        };
        await this.events.publish(tx, {
          type: CRM_LEAD_CONVERTED_EVENT,
          payload: { ...payload },
          actorId: tenant.userId,
        });
        return {
          lead: converted,
          account,
          contact,
          deal: deal ? dealToApi(deal) : null,
        };
      }),
    );
  }
}

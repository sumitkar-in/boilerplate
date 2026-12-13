import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ACCOUNTING_FEATURE_KEY,
  CRM_LEAD_CONVERTED_EVENT,
  type CrmLeadConvertedPayload,
} from '@boilerplate/contracts';
import { EventRegistry } from '../../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../../core/events/events.types';
import { CrmService } from '../../crm';
import { PartiesService } from '../parties.service';

/** Same account always yields the same code, so a retry cannot make a second party. Fits the 40-char party code. */
export const crmPartyCode = (prefix: string, accountId: string) =>
  `${prefix}${accountId.replace(/-/g, '')}`;

/**
 * T-181: a converted CRM lead becomes an accounting customer.
 *
 * The party, its sub-ledger and the CRM link are written in the relay's transaction (the same one that
 * records the inbox row), so they commit together or not at all, and a retry changes nothing. Without the
 * default chart installed the party cannot be made (409): the relay retries with backoff and dead-letters
 * after its attempts, and an adviser can install the chart and re-queue. When accounting is off for the
 * tenant the handler is skipped and the event is not replayed later.
 */
@Injectable()
export class CrmLeadConvertedHandler implements OnModuleInit {
  constructor(
    private readonly registry: EventRegistry,
    private readonly crm: CrmService,
    private readonly parties: PartiesService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    this.registry.register({
      eventType: CRM_LEAD_CONVERTED_EVENT,
      name: 'accounting.crm-lead-converted',
      featureKey: ACCOUNTING_FEATURE_KEY,
      handle: (event, ctx) => this.handle(event, ctx),
    });
  }

  async handle(event: EventEnvelope, ctx: EventHandlerContext): Promise<void> {
    const { accountId } = event.payload as Partial<CrmLeadConvertedPayload>;
    if (typeof accountId !== 'string') {
      throw new Error(`Event ${event.id} has no accountId`);
    }
    const { tx } = ctx;
    const account = await this.crm.getAccountInTx(tx, accountId);
    if (account.accountingPartyId) return; // already linked, by an earlier run or by hand
    const existing = await this.parties.findByCrmAccountInTx(tx, accountId);
    const partyId =
      existing?.id ??
      (
        await this.parties.createInTx(
          tx,
          {
            code: crmPartyCode(
              this.config.getOrThrow<string>('CRM_PARTY_CODE_PREFIX'),
              accountId,
            ),
            name: account.name,
            kind: 'customer',
            email: account.email ?? undefined,
            phone: account.phone ?? undefined,
          },
          accountId,
        )
      ).id;
    await this.crm.linkAccountingPartyInTx(tx, accountId, partyId);
  }
}

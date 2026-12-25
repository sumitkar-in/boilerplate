import {
  APPROVAL_DECIDED_EVENT,
  HR_BANK_CHANGE_SUBJECT,
} from '@boilerplate/contracts';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { EventRegistry } from '../../core/events/event-registry.service';
import { BankChangesService } from './bank-changes.service';

type Outcome = {
  subject: string;
  subjectId: string;
  outcome: 'approved' | 'rejected';
};

@Injectable()
export class BankApprovalOutcome implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly changes: BankChangesService,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: APPROVAL_DECIDED_EVENT,
      name: 'people.apply-bank-change',
      featureKey: 'people',
      handle: async (event, { tx }) => {
        const { subject, subjectId, outcome } = event.payload as Outcome;
        if (subject !== HR_BANK_CHANGE_SUBJECT || !event.actorId) return;
        await this.changes.decided(tx, subjectId, outcome, event.actorId);
      },
    });
  }
}

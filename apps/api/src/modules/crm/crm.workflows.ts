import type { CrmDealStatus, CrmLeadStatus } from '@boilerplate/contracts';
import { defineWorkflow } from '../../core/workflow';

export const leadWorkflow = defineWorkflow<CrmLeadStatus>({
  initial: 'new',
  transitions: {
    new: ['contacted', 'qualified', 'lost', 'converted'],
    contacted: ['new', 'qualified', 'lost', 'converted'],
    qualified: ['contacted', 'lost', 'converted'],
    lost: ['new'],
    converted: [],
  },
});

export const dealWorkflow = defineWorkflow<CrmDealStatus>({
  initial: 'open',
  transitions: { open: ['won', 'lost'], won: ['open'], lost: ['open'] },
});

export const dealStatusForStage = (stage: {
  isWon: boolean;
  isLost: boolean;
}): CrmDealStatus => (stage.isWon ? 'won' : stage.isLost ? 'lost' : 'open');

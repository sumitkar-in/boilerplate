import React from 'react';
import { MoneyDisplay } from "../Money";
import { StatusPill } from "../StatusIndicators";
import { KanbanBoard, type KanbanColumn } from './KanbanBoard';

export interface LeadItem {
  id: string;
  name: string;
  company?: string;
  stageId: string;
  stageLabel: string;
  valueMinor: string;
  currency?: string;
  ownerName?: string;
}

export interface LeadBoardProps {
  stages: Array<{ id: string; title: string }>;
  leads: LeadItem[];
  onMoveLead?: (leadId: string, toStageId: string) => void;
  onSelectLead?: (lead: LeadItem) => void;
}

export const LeadBoard: React.FC<LeadBoardProps> = ({
  stages,
  leads,
  onMoveLead,
  onSelectLead,
}) => {

  const columns: KanbanColumn<LeadItem>[] = stages.map((stage) => ({
    id: stage.id,
    title: stage.title,
    items: leads.filter((l) => l.stageId === stage.id),
  }));

  return (
    <KanbanBoard
      columns={columns}
      getItemId={(lead) => lead.id}
      onMoveItem={onMoveLead}
      renderCard={(lead) => (
        <button
          type="button"
          onClick={() => onSelectLead?.(lead)}
          className="text-start w-full flex flex-col gap-1.5"
        >
          <div className="font-medium text-sm">{lead.name}</div>
          {lead.company && <div className="text-xs opacity-70">{lead.company}</div>}
          <div className="flex items-center justify-between gap-2 pt-1">
            <MoneyDisplay minorUnits={lead.valueMinor} currency={lead.currency} className="text-xs" />
            <StatusPill label={lead.stageLabel} tone="info" dot={false} />
          </div>
          {lead.ownerName && (
            <div className="text-[11px] opacity-60">
              {`Owner: ${lead.ownerName}`}
            </div>
          )}
        </button>
      )}
    />
  );
};

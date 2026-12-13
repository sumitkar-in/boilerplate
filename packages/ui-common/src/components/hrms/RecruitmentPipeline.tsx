import React from 'react';
import { StatusPill } from "../StatusIndicators";
import { KanbanBoard, type KanbanColumn } from '../crm/KanbanBoard';

export interface CandidateItem {
  id: string;
  name: string;
  role: string;
  stageId: string;
  stageLabel: string;
}

export interface RecruitmentPipelineProps {
  stages: Array<{ id: string; title: string }>;
  candidates: CandidateItem[];
  onMoveCandidate?: (candidateId: string, toStageId: string) => void;
  onSelectCandidate?: (candidate: CandidateItem) => void;
}

export const RecruitmentPipeline: React.FC<RecruitmentPipelineProps> = ({
  stages,
  candidates,
  onMoveCandidate,
  onSelectCandidate,
}) => {

  const columns: KanbanColumn<CandidateItem>[] = stages.map((stage) => ({
    id: stage.id,
    title: stage.title,
    items: candidates.filter((c) => c.stageId === stage.id),
  }));

  return (
    <KanbanBoard
      columns={columns}
      getItemId={(c) => c.id}
      onMoveItem={onMoveCandidate}
      renderCard={(c) => (
        <button
          type="button"
          onClick={() => onSelectCandidate?.(c)}
          className="text-start w-full flex flex-col gap-1"
        >
          <span className="font-medium text-sm">{c.name}</span>
          <span className="text-xs opacity-70">{c.role}</span>
          <div className="pt-1">
            <StatusPill
              label={c.stageLabel}
              tone="info"
              dot={false}
            />
          </div>
        </button>
      )}
    />
  );
};

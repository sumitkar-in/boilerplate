import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../Button';
import { Badge, type StatusTone } from '../StatusIndicators';
import { ProjectTaskCard, type ProjectTaskCardData } from './ProjectTaskCard';

export interface ProjectKanbanColumn {
  id: string;
  title: string;
  tone?: StatusTone;
  tasks: ProjectTaskCardData[];
}

export interface ProjectKanbanBoardProps {
  columns: ProjectKanbanColumn[];
  onCardClick?: (task: ProjectTaskCardData) => void;
  onAddCard?: (columnId: string) => void;
  onMoveTask?: (taskId: string, toColumnId: string) => void;
}

const DOT_CLASSES: Record<StatusTone, string> = {
  info: 'bg-[var(--accent)]',
  warning: 'bg-[var(--warning)]',
  success: 'bg-[var(--success)]',
  danger: 'bg-[var(--danger)]',
  neutral: 'bg-[var(--text-muted)]',
};

export const ProjectKanbanBoard: React.FC<ProjectKanbanBoardProps> = ({
  columns,
  onCardClick,
  onAddCard,
  onMoveTask,
}) => {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);

  return (
    <div className="flex items-start gap-3 overflow-x-auto pb-2">
      {columns.map((col, colIdx) => {
        const tone = col.tone ?? 'neutral';
        const isDropTarget = dragOverColId === col.id && draggedTaskId !== null;
        return (
          <section
            key={col.id}
            aria-label={col.title}
            onDragOver={(e) => {
              if (!onMoveTask) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dragOverColId !== col.id) setDragOverColId(col.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setDragOverColId((cur) => (cur === col.id ? null : cur));
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = draggedTaskId || e.dataTransfer.getData('text/plain');
              if (id && onMoveTask && !col.tasks.some((t) => t.id === id)) {
                onMoveTask(id, col.id);
              }
              setDraggedTaskId(null);
              setDragOverColId(null);
            }}
            className={`flex min-w-[220px] flex-1 max-w-[290px] flex-col gap-2.5 rounded-lg border p-2.5 transition-colors ${
              isDropTarget
                ? 'border-[var(--accent)] bg-[var(--accent-bg)]'
                : 'border-[var(--border)] bg-[var(--surface-soft)]'
            }`}
          >
            <header className="flex items-center justify-between gap-2 px-1">
              <div className="inline-flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${DOT_CLASSES[tone]}`} aria-hidden="true" />
                <h3 className="m-0 text-xs font-semibold text-[var(--text-h)]">{col.title}</h3>
                <Badge tone="neutral">{col.tasks.length}</Badge>
              </div>
            </header>

            <div className="flex flex-col gap-2">
              {col.tasks.map((task) => (
                <ProjectTaskCard
                  key={task.id}
                  task={task}
                  onClick={onCardClick}
                  draggable={Boolean(onMoveTask)}
                  isDragging={draggedTaskId === task.id}
                  onDragStart={(e) => {
                    setDraggedTaskId(task.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', task.id);
                  }}
                  onDragEnd={() => {
                    setDraggedTaskId(null);
                    setDragOverColId(null);
                  }}
                  onKeyDown={(e) => {
                    if (!onMoveTask || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
                    const isRtl =
                      typeof document !== 'undefined' &&
                      document.documentElement.dir === 'rtl';
                    const step = e.key === 'ArrowRight' ? (isRtl ? -1 : 1) : (isRtl ? 1 : -1);
                    const targetCol = columns[colIdx + step];
                    if (targetCol) {
                      e.preventDefault();
                      onMoveTask(task.id, targetCol.id);
                    }
                  }}
                />
              ))}
            </div>

            {onAddCard && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onAddCard(col.id)}
                className="w-full !justify-start !px-1.5 !text-[var(--text-muted)] hover:!text-[var(--text-h)]"
              >
                <Plus size={14} aria-hidden="true" />
                New
              </Button>
            )}
          </section>
        );
      })}
    </div>
  );
};

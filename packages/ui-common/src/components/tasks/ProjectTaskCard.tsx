import React from 'react';
import { MessageSquare } from 'lucide-react';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export type ProjectTaskPriority = 'low' | 'medium' | 'high';

export interface ProjectTaskAssignee {
  id: string;
  name: string;
  initials: string;
}

export interface ProjectTaskCardData {
  id: string;
  title: string;
  priority: ProjectTaskPriority;
  commentCount?: number;
  dateRange?: string;
  assignees?: ProjectTaskAssignee[];
}

export interface ProjectTaskCardProps {
  task: ProjectTaskCardData;
  onClick?: (task: ProjectTaskCardData) => void;
  draggable?: boolean;
  isDragging?: boolean;
  onDragStart?: (e: React.DragEvent<HTMLElement>) => void;
  onDragEnd?: (e: React.DragEvent<HTMLElement>) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLElement>) => void;
}

const PRIORITY_META: Record<ProjectTaskPriority, { label: string; tone: StatusTone }> = {
  low: { label: 'Low', tone: 'success' },
  medium: { label: 'Medium', tone: 'warning' },
  high: { label: 'High', tone: 'danger' },
};

export const ProjectTaskCard: React.FC<ProjectTaskCardProps> = ({
  task,
  onClick,
  draggable = false,
  isDragging = false,
  onDragStart,
  onDragEnd,
  onKeyDown,
}) => {
  const prio = PRIORITY_META[task.priority];

  return (
    <article
      tabIndex={onClick || draggable ? 0 : undefined}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={() => onClick?.(task)}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented) return;
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick(task);
        }
      }}
      className={`flex flex-col gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-start shadow-xs transition-all ${
        onClick || draggable
          ? 'cursor-pointer hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]'
          : ''
      } ${draggable ? 'active:cursor-grabbing' : ''} ${
        isDragging ? 'opacity-50 scale-[0.98]' : ''
      }`}
    >
      <div>
        <StatusPill label={prio.label} tone={prio.tone} dot={false} />
      </div>

      <p className="m-0 text-sm font-medium text-[var(--text-h)] leading-snug line-clamp-3">
        {task.title}
      </p>

      <div className="flex items-center justify-between gap-2 pt-0.5 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1">
          <MessageSquare size={12} aria-hidden="true" />
          <span>{task.commentCount ?? 0}</span>
        </span>
        {task.assignees && task.assignees.length > 0 && (
          <div className="flex items-center gap-1">
            {task.assignees.slice(0, 3).map((person) => (
              <span
                key={person.id}
                title={person.name}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface-soft)] border border-[var(--border)] text-[10px] font-semibold leading-none text-[var(--text-h)]"
              >
                {person.initials}
              </span>
            ))}
          </div>
        )}
      </div>

      {task.dateRange && (
        <div className="text-[11px] text-[var(--text-muted)]">{task.dateRange}</div>
      )}
    </article>
  );
};

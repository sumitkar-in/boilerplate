import React from 'react';
import { FolderKanban, Plus, Star } from 'lucide-react';
import { Button } from '../Button';

export interface ProjectSidebarItem {
  id: string;
  name: string;
  icon?: string;
  starred?: boolean;
}

export interface ProjectSidebarListProps {
  title?: string;
  projects: ProjectSidebarItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  onCreateProject?: () => void;
  onToggleStar?: (id: string) => void;
}

export const ProjectSidebarList: React.FC<ProjectSidebarListProps> = ({
  title = 'Projects',
  projects,
  selectedId,
  onSelect,
  onCreateProject,
  onToggleStar,
}) => (
  <aside
    aria-label={title}
    className="flex h-full flex-col gap-2 border-e border-[var(--border)] bg-[var(--surface)] p-3 text-[var(--text)]"
  >
    <div className="flex items-center justify-between gap-2 px-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
        {title}
      </span>
      {onCreateProject && (
        <Button variant="ghost" size="sm" onClick={onCreateProject} aria-label="New project">
          <Plus size={14} aria-hidden="true" />
        </Button>
      )}
    </div>

    <div className="flex flex-col gap-1">
      {projects.map((project) => {
        const active = project.id === selectedId;
        return (
          <div
            key={project.id}
            className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors ${
              active
                ? 'bg-[var(--accent-bg)] text-[var(--accent)] font-medium'
                : 'hover:bg-[var(--surface-hover)] text-[var(--text)]'
            }`}
          >
            <button
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(project.id)}
              className="flex flex-1 items-center gap-2 text-start text-sm truncate focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded"
            >
              {project.icon ? (
                <span aria-hidden="true">{project.icon}</span>
              ) : (
                <FolderKanban size={14} className="shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{project.name}</span>
            </button>
            {onToggleStar && (
              <button
                type="button"
                aria-label={project.starred ? `Unstar ${project.name}` : `Star ${project.name}`}
                aria-pressed={Boolean(project.starred)}
                onClick={() => onToggleStar(project.id)}
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--warning)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded"
              >
                <Star
                  size={13}
                  className={project.starred ? 'fill-[var(--warning)] text-[var(--warning)]' : ''}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        );
      })}
    </div>
  </aside>
);

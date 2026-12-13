import React from 'react';
import { Filter, Search, UserRound } from 'lucide-react';

export interface TaskFilterOption {
  key: string;
  label: string;
}

export interface TaskFilterAssigneeOption {
  id: string;
  name: string;
}

export interface TaskFilterBarProps {
  search: string;
  status: string;
  type: string;
  priority: string;
  assigneeIds: string[];
  statusOptions: TaskFilterOption[];
  typeOptions: TaskFilterOption[];
  priorityOptions: TaskFilterOption[];
  assigneeOptions: TaskFilterAssigneeOption[];
  onSearch: (value: string) => void;
  onStatus: (value: string) => void;
  onType: (value: string) => void;
  onPriority: (value: string) => void;
  onAssignees: (value: string[]) => void;
  onClear: () => void;
}

export const TaskFilterBar: React.FC<TaskFilterBarProps> = ({
  search,
  status,
  type,
  priority,
  assigneeIds,
  statusOptions,
  typeOptions,
  priorityOptions,
  assigneeOptions,
  onSearch,
  onStatus,
  onType,
  onPriority,
  onAssignees,
  onClear,
}) => {
  const selectedNames = assigneeOptions
    .filter((item) => assigneeIds.includes(item.id))
    .map((item) => item.name);

  return (
    <div className="tasks-filters">
      <label className="tasks-search">
        <Search size={16} aria-hidden="true" />
        <input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search key, summary, description"
          aria-label="Search tasks"
        />
      </label>
      <select value={status} onChange={(e) => onStatus(e.target.value)} aria-label="Filter by status">
        <option value="">All status</option>
        {statusOptions.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
      <select value={type} onChange={(e) => onType(e.target.value)} aria-label="Filter by type">
        <option value="">All types</option>
        {typeOptions.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
      <select value={priority} onChange={(e) => onPriority(e.target.value)} aria-label="Filter by priority">
        <option value="">All priorities</option>
        {priorityOptions.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
      <details className="tasks-assignee-filter">
        <summary>
          <UserRound size={14} aria-hidden="true" /> {selectedNames.length ? selectedNames.join(', ') : 'Any assignee'}
        </summary>
        <div>
          {assigneeOptions.map((assignee) => (
            <label key={assignee.id}>
              <input
                type="checkbox"
                checked={assigneeIds.includes(assignee.id)}
                onChange={(e) =>
                  onAssignees(
                    e.target.checked
                      ? [...assigneeIds, assignee.id]
                      : assigneeIds.filter((id) => id !== assignee.id),
                  )
                }
              />
              {assignee.name}
            </label>
          ))}
          {assigneeOptions.length === 0 && <p>No employees</p>}
        </div>
      </details>
      <button type="button" onClick={onClear}>
        <Filter size={14} aria-hidden="true" /> Clear
      </button>
    </div>
  );
};

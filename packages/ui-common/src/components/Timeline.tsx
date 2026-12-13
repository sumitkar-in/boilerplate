import React from 'react';
import { Clock } from 'lucide-react';

export interface TimelineEntry {
  id: string;
  title: string;
  actor?: string;
  timestamp: string;
  description?: string;
  icon?: React.ReactNode;
}

export interface TimelineProps {
  entries: TimelineEntry[];
  emptyLabel?: string;
  className?: string;
}

export const Timeline: React.FC<TimelineProps> = ({
  entries,
  emptyLabel = 'No activity yet',
  className = '',
}) => {
  if (entries.length === 0) {
    return <p className="text-sm opacity-60">{emptyLabel}</p>;
  }
  return (
    <ol className={`relative border-s border-[var(--border)] ps-4 flex flex-col gap-4 ${className}`.trim()}>
      {entries.map((entry) => (
        <li key={entry.id} className="relative flex flex-col gap-0.5">
          <span className="absolute -start-[25px] top-0.5 w-4 h-4 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center">
            {entry.icon ?? <Clock className="w-2.5 h-2.5 opacity-70" />}
          </span>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-medium">{entry.title}</span>
            <time className="text-xs opacity-60">{entry.timestamp}</time>
          </div>
          {entry.actor && <span className="text-xs opacity-70">{entry.actor}</span>}
          {entry.description && <p className="text-xs opacity-80">{entry.description}</p>}
        </li>
      ))}
    </ol>
  );
};

export const ActivityFeed = Timeline;

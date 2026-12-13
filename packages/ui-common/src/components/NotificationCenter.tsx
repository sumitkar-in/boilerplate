import React from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Badge } from './StatusIndicators';

export interface NotificationItem {
  id: string;
  title: string;
  body?: string;
  timestamp: string;
  read: boolean;
}

export interface NotificationCenterProps {
  items: NotificationItem[];
  unreadCount: number;
  title?: string;
  emptyLabel?: string;
  markAllLabel?: string;
  onItemClick?: (item: NotificationItem) => void;
  onMarkAllRead?: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  items,
  unreadCount,
  title = 'Notifications',
  emptyLabel = 'No notifications',
  markAllLabel = 'Mark all read',
  onItemClick,
  onMarkAllRead,
}) => {
  const [open, setOpen] = React.useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={title}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-lg border border-[var(--border)] hover:opacity-80"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -end-1">
            <Badge tone="danger">{unreadCount}</Badge>
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label={title}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          className="absolute end-0 mt-2 w-80 max-h-96 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-lg z-50 p-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
            <span className="text-sm font-semibold">{title}</span>
            {onMarkAllRead && unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-xs flex items-center gap-1 opacity-75 hover:opacity-100"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {markAllLabel}
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="text-xs opacity-60 py-4 text-center">{emptyLabel}</p>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onItemClick?.(item)}
                className={`text-start p-2 rounded border border-[var(--border)] flex flex-col gap-0.5 ${
                  item.read ? 'opacity-65' : 'bg-sky-500/5'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  <span>{item.title}</span>
                  <span className="opacity-60">{item.timestamp}</span>
                </div>
                {item.body && <span className="text-xs opacity-75">{item.body}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};

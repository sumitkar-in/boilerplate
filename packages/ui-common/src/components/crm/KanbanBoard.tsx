import React from 'react';
import { Card } from "../FeedbackContainers";

export interface KanbanColumn<T> {
  id: string;
  title: string;
  items: T[];
  totalLabel?: string;
}

export interface KanbanBoardProps<T> {
  columns: KanbanColumn<T>[];
  getItemId: (item: T) => string;
  renderCard: (item: T) => React.ReactNode;
  onMoveItem?: (itemId: string, toColumnId: string) => void;
}

export function KanbanBoard<T>({
  columns,
  getItemId,
  renderCard,
  onMoveItem,
}: KanbanBoardProps<T>) {
  const [draggedId, setDraggedId] = React.useState<string | null>(null);

  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {columns.map((col, colIdx) => (
        <div
          key={col.id}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (draggedId && onMoveItem) onMoveItem(draggedId, col.id);
            setDraggedId(null);
          }}
          className="min-w-[270px] w-72 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>{col.title}</span>
            <span className="text-xs opacity-65">
              {col.totalLabel ?? col.items.length}
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {col.items.length === 0 ? (
              <p className="text-xs opacity-50 py-4 text-center">
                {'No items'}
              </p>
            ) : (
              col.items.map((item) => {
                const id = getItemId(item);
                return (
                  <div
                    key={id}
                    tabIndex={onMoveItem ? 0 : undefined}
                    draggable={Boolean(onMoveItem)}
                    onDragStart={() => setDraggedId(id)}
                    onKeyDown={(e) => {
                      if (!onMoveItem || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
                      const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
                      const step = e.key === 'ArrowRight' ? (isRtl ? -1 : 1) : (isRtl ? 1 : -1);
                      const targetCol = columns[colIdx + step];
                      if (targetCol) {
                        e.preventDefault();
                        onMoveItem(id, targetCol.id);
                      }
                    }}
                    className="focus:outline-none focus:ring-2 focus:ring-[var(--accent)] rounded-lg"
                  >
                    <Card className="p-3 cursor-grab">{renderCard(item)}</Card>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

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
  // Phones show one column at a time; the stage strip says where you are.
  const boardRef = React.useRef<HTMLDivElement>(null);
  const stripRef = React.useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState(0);

  const goTo = (index: number) => {
    const col = boardRef.current?.children[index] as HTMLElement | undefined;
    col?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  };

  const onBoardScroll = () => {
    const board = boardRef.current;
    const first = board?.firstElementChild as HTMLElement | null;
    if (!board || !first) return;
    const step = first.offsetWidth + parseFloat(getComputedStyle(board).columnGap || '0');
    setActive(Math.min(columns.length - 1, Math.round(Math.abs(board.scrollLeft) / step)));
  };

  React.useEffect(() => {
    const chip = stripRef.current?.children[active] as HTMLElement | undefined;
    chip?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [active]);

  return (
    <div className="flex flex-col gap-2">
    <div ref={stripRef} className="flex gap-1.5 overflow-x-auto md:hidden">
      {columns.map((col, i) => (
        <button
          key={col.id}
          type="button"
          aria-current={i === active ? 'true' : undefined}
          onClick={() => goTo(i)}
          className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-medium whitespace-nowrap ${
            i === active
              ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
          }`}
        >
          {col.title}
          <span className="text-xs opacity-70">{col.totalLabel ?? col.items.length}</span>
        </button>
      ))}
    </div>
    <div
      ref={boardRef}
      onScroll={onBoardScroll}
      className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory md:snap-none"
    >
      {columns.map((col, colIdx) => (
        <div
          key={col.id}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (draggedId && onMoveItem) onMoveItem(draggedId, col.id);
            setDraggedId(null);
          }}
          className="w-[85%] shrink-0 snap-start md:w-72 md:min-w-[270px] rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-col gap-2"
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
    </div>
  );
}

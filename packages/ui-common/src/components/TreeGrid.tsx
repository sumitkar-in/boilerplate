import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export interface TreeGridColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => React.ReactNode;
}

export interface TreeGridNode<T> {
  id: string;
  data: T;
  children?: TreeGridNode<T>[];
}

export interface TreeGridProps<T> {
  nodes: TreeGridNode<T>[];
  columns: TreeGridColumn<T>[];
  defaultExpanded?: boolean;
  onRowClick?: (node: TreeGridNode<T>) => void;
}

export function TreeGrid<T>({
  nodes,
  columns,
  defaultExpanded = true,
  onRowClick,
}: TreeGridProps<T>) {
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});

  const isExpanded = (id: string) =>
    collapsed[id] !== undefined ? !collapsed[id] : defaultExpanded;

  const toggle = (id: string) =>
    setCollapsed((prev) => ({ ...prev, [id]: isExpanded(id) }));

  const renderRows = (items: TreeGridNode<T>[], depth: number): React.ReactNode[] =>
    items.flatMap((node) => {
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const expanded = isExpanded(node.id);
      const row = (
        <tr
          key={node.id}
          aria-level={depth + 1}
          aria-expanded={hasChildren ? expanded : undefined}
          tabIndex={onRowClick ? 0 : undefined}
          onClick={() => onRowClick?.(node)}
          onKeyDown={(e) => {
            if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onRowClick(node);
            }
          }}
          className={`border-b border-[var(--border)] hover:bg-[var(--surface-hover,rgba(0,0,0,0.03))] ${
            onRowClick ? 'cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent)]' : ''
          }`}
        >
          {columns.map((col, colIdx) => (
            <td
              key={col.key}
              className={`py-2 px-3 text-sm ${col.align === 'right' ? 'text-end' : 'text-start'}`}
            >
              {colIdx === 0 ? (
                <div className="flex items-center gap-1" style={{ paddingInlineStart: `${depth * 18}px` }}>
                  {hasChildren ? (
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={expanded ? 'Collapse row' : 'Expand row'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(node.id);
                      }}
                      className="p-0.5 opacity-70 hover:opacity-100"
                    >
                      {expanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ) : (
                    <span className="w-4 inline-block" />
                  )}
                  {col.render(node.data)}
                </div>
              ) : (
                col.render(node.data)
              )}
            </td>
          ))}
        </tr>
      );
      if (hasChildren && expanded && node.children) {
        return [row, ...renderRows(node.children, depth + 1)];
      }
      return [row];
    });

  return (
    <div className="overflow-x-auto border border-[var(--border)] rounded-lg">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-[var(--border)] text-xs uppercase opacity-70">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`py-2 px-3 font-medium ${col.align === 'right' ? 'text-end' : 'text-start'}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{renderRows(nodes, 0)}</tbody>
      </table>
    </div>
  );
}

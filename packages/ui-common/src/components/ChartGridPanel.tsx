import { type ReactNode, useState } from 'react';
import { LayoutDashboard, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Card } from './FeedbackContainers';
import { EmptyState } from './LoadingEmptyStates';

export interface ChartGridItem {
  id: string;
  name: string;
  description?: string | null;
  placement?: string;
}

export interface ChartGridPanelProps<T extends ChartGridItem = ChartGridItem> {
  charts: T[];
  manage?: boolean;
  canCreate?: boolean;
  emptyHint?: string;
  createDisabledHint?: string;
  onCreateClick?: () => void;
  onTogglePin?: (chart: T) => void;
  onEditChart?: (chart: T) => void;
  onDeleteChart?: (chart: T) => Promise<void> | void;
  renderChart: (chart: T) => ReactNode;
}

export function ChartGridPanel<T extends ChartGridItem>({
  charts,
  manage = false,
  canCreate = true,
  emptyHint,
  createDisabledHint = 'Create a table before adding a chart.',
  onCreateClick,
  onTogglePin,
  onEditChart,
  onDeleteChart,
  renderChart,
}: ChartGridPanelProps<T>) {
  const [pendingDelete, setPendingDelete] = useState<T | null>(null);

  return (
    <div className="flex flex-col gap-4">
      {manage && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={onCreateClick} disabled={!canCreate}>
            <Plus size={16} aria-hidden="true" /> New chart
          </Button>
          {!canCreate && <p className="text-xs text-[var(--text-muted)]">{createDisabledHint}</p>}
        </div>
      )}

      {charts.length === 0 ? (
        <EmptyState
          icon={<LayoutDashboard size={28} aria-hidden="true" />}
          title="No charts yet"
          description={
            emptyHint ??
            (manage
              ? 'Build a bar, line, pie, or KPI card from a saved query or an ad hoc filter.'
              : 'Pin a chart to the dashboard from the BPQL Charts tab.')
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {charts.map((chart) => (
            <Card
              key={chart.id}
              title={chart.name}
              subtitle={chart.description ?? undefined}
              actions={
                manage ? (
                  <div className="flex items-center gap-1">
                    {onTogglePin && (
                      <Button
                        variant={chart.placement === 'dashboard' ? 'secondary' : 'ghost'}
                        size="sm"
                        onClick={() => onTogglePin(chart)}
                        aria-label={chart.placement === 'dashboard' ? 'Unpin from dashboard' : 'Pin to dashboard'}
                        title={chart.placement === 'dashboard' ? 'Unpin from dashboard' : 'Pin to dashboard'}
                      >
                        <LayoutDashboard size={14} aria-hidden="true" />
                      </Button>
                    )}
                    {onEditChart && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEditChart(chart)}
                        aria-label="Edit chart"
                        title="Edit chart"
                      >
                        <Pencil size={14} aria-hidden="true" />
                      </Button>
                    )}
                    {onDeleteChart && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPendingDelete(chart)}
                        aria-label="Delete chart"
                        title="Delete chart"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                ) : undefined
              }
            >
              {renderChart(chart)}
            </Card>
          ))}
        </div>
      )}

      {onDeleteChart && (
        <ConfirmDialog
          isOpen={pendingDelete !== null}
          title="Delete chart?"
          message={pendingDelete ? `Delete "${pendingDelete.name}"?` : ''}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          danger
          onConfirm={() => {
            if (!pendingDelete) return;
            const target = pendingDelete;
            setPendingDelete(null);
            void onDeleteChart(target);
          }}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}

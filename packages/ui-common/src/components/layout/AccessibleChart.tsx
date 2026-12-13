import React from 'react';
import { Table } from 'lucide-react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';

export type ChartKind = 'line' | 'bar' | 'stacked' | 'donut' | 'ageing';

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
}

export interface AccessibleChartProps {
  title: string;
  kind: ChartKind;
  data: Array<Record<string, string | number>>;
  xKey: string;
  series: ChartSeries[];
  chartLabel?: string;
  tableLabel?: string;
}

export const AccessibleChart: React.FC<AccessibleChartProps> = ({
  title,
  kind,
  data,
  xKey,
  series,
  chartLabel = 'Chart',
  tableLabel = 'Table',
}) => {
  const [showTable, setShowTable] = React.useState(false);
  const maxVal = Math.max(
    1,
    ...data.flatMap((row) =>
      kind === 'stacked'
        ? [series.reduce((acc, s) => acc + Number(row[s.key] ?? 0), 0)]
        : series.map((s) => Number(row[s.key] ?? 0)),
    ),
  );

  return (
    <Card
      title={title}
      actions={
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={showTable}
          icon={<Table className="w-3.5 h-3.5" aria-hidden="true" />}
          onClick={() => setShowTable((v) => !v)}
        >
          {showTable ? chartLabel : tableLabel}
        </Button>
      }
    >
      {showTable ? (
        <table className="w-full text-xs border-collapse">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-[var(--border)]">
              <th scope="col" className="py-1.5 px-2 text-start">{xKey}</th>
              {series.map((s) => (
                <th scope="col" key={s.key} className="py-1.5 px-2 text-end">{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, idx) => (
              <tr key={idx} className="border-b border-[var(--border)]">
                <td className="py-1.5 px-2">{String(row[xKey] ?? '')}</td>
                {series.map((s) => (
                  <td key={s.key} className="py-1.5 px-2 text-end tabular-nums">
                    {String(row[s.key] ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : kind === 'donut' ? (
        <div className="flex flex-wrap items-center gap-4">
          {data.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2 text-xs">
              <span
                className="w-3 h-3 rounded-full inline-block"
                style={{ backgroundColor: series[idx % series.length]?.color ?? '#0ea5e9' }}
              />
              <span>{String(row[xKey] ?? '')}:</span>
              <span className="font-semibold tabular-nums">
                {String(row[series[0]?.key ?? 'value'] ?? 0)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {data.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2 text-xs">
              <span className="w-16 truncate opacity-75">{String(row[xKey] ?? '')}</span>
              <div className="flex-1 flex gap-1 items-center h-4">
                {series.map((s) => {
                  const pct = Math.round((Number(row[s.key] ?? 0) / maxVal) * 100);
                  return (
                    <div
                      key={s.key}
                      title={`${s.label}: ${row[s.key] ?? 0}`}
                      className="h-3 rounded transition-all"
                      style={{ width: `${pct}%`, backgroundColor: s.color }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

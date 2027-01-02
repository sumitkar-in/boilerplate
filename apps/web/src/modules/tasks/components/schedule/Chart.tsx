import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { ScheduleItem } from "../../api";
import { today } from "../format-day";
import { daysBetween, span } from "./dates";

const ROW = 28;
const LABEL = 220;
const DAY = 14;

export type ChartRow = { id: string; label: string; item?: ScheduleItem };

/** Bars over days. A row without an item heads a group. Arrows run from a blocker to what waits for it. */
export function Chart({
  rows,
  from,
  to,
  arrows,
}: {
  rows: ChartRow[];
  from: string;
  to: string;
  arrows?: boolean;
}) {
  const { t } = useTranslation();
  const days = daysBetween(from, to) + 1;
  const bars = new Map(
    rows.flatMap((row, index) => {
      const range = row.item && span(row.item);
      if (!row.item || !range) return [];
      const left = Math.max(0, daysBetween(from, range.start));
      const right = Math.min(days, daysBetween(from, range.end) + 1);
      return [
        [
          row.item.id,
          {
            x: LABEL + left * DAY,
            width: Math.max(1, right - left) * DAY,
            y: index * ROW + ROW,
            item: row.item,
          },
        ],
      ] as const;
    }),
  );
  const months = Array.from({ length: days }, (_, i) => i).filter(
    (i) =>
      new Date(Date.parse(from) + i * 86_400_000).getUTCDate() === 1,
  );
  const height = rows.length * ROW + ROW;
  const now = today();
  const nowX = LABEL + (daysBetween(from, now) + 0.5) * DAY;

  return (
    <div className="overflow-x-auto">
      <svg width={LABEL + days * DAY} height={height} className="text-xs">
        <defs>
          <marker id="task-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L8 4L0 8Z" fill="currentColor" />
          </marker>
        </defs>
        {months.map((i) => (
          <g key={i}>
            <line x1={LABEL + i * DAY} y1={0} x2={LABEL + i * DAY} y2={height} stroke="var(--border)" />
            <text x={LABEL + i * DAY + 4} y={16} fill="currentColor">
              {new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 7)}
            </text>
          </g>
        ))}
        {now >= from && now <= to && (
          <line
            data-testid="today"
            x1={nowX}
            y1={0}
            x2={nowX}
            y2={height}
            stroke="var(--accent)"
            strokeWidth={2}
            strokeDasharray="4 3"
          >
            <title>{t("tasks.schedule.today")}</title>
          </line>
        )}
        {rows.map((row, index) => (
          <text
            key={row.id}
            x={row.item ? 8 : 0}
            y={index * ROW + ROW + 18}
            fill="currentColor"
            fontWeight={row.item ? 400 : 700}
          >
            {row.label.length > 32 ? `${row.label.slice(0, 31)}…` : row.label}
          </text>
        ))}
        {[...bars.values()].map((bar) => (
          <Link key={bar.item.id} to={`/tasks/${bar.item.taskKey}`}>
            <rect
              x={bar.x}
              y={bar.y + 6}
              width={bar.width}
              height={ROW - 12}
              rx={4}
              fill="var(--accent, #4f7cff)"
              opacity={bar.item.completedAt ? 0.4 : 0.9}
            >
              <title>
                {bar.item.taskKey} {bar.item.title}: {span(bar.item)!.start} – {span(bar.item)!.end}
              </title>
            </rect>
          </Link>
        ))}
        {arrows &&
          [...bars.values()].flatMap((bar) =>
            (bar.item.blockedBy ?? []).map((id) => {
              const source = bars.get(id);
              if (!source) return null;
              const startX = source.x + source.width;
              return (
                <path
                  key={`${id}-${bar.item.id}`}
                  data-testid="dependency"
                  d={`M${startX} ${source.y + ROW / 2} h6 V${bar.y + ROW / 2} H${bar.x}`}
                  fill="none"
                  stroke="currentColor"
                  markerEnd="url(#task-arrow)"
                />
              );
            }),
          )}
      </svg>
    </div>
  );
}

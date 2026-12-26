import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { getRoadmap, type RoadmapItem } from "../../api";
import { useAction } from "../../hooks/useAction";
import { Chart } from "./Chart";
import { monthRange, span } from "./dates";
import { MonthNav } from "./MonthNav";

const MONTHS = 6;

/** Goals and epics of every project you can see, over half a year. */
export function Roadmap() {
  const { t } = useTranslation();
  const run = useAction();
  const [items, setItems] = useState<RoadmapItem[]>([]);
  const [offset, setOffset] = useState(0);
  const { from, to } = monthRange(offset, MONTHS);

  useEffect(() => {
    void run(async () => setItems(await getRoadmap()));
  }, [run]);

  const dated = items.filter((item) => {
    const range = span(item);
    return range && range.start <= to && range.end >= from;
  });

  return (
    <section aria-label={t("tasks.scope.roadmap")} className="flex flex-col gap-2">
      <MonthNav
        label={`${from} – ${to}`}
        onMove={(step) => setOffset((o) => o + step)}
      />
      {dated.length > 0 && (
        <Chart
          from={from}
          to={to}
          rows={dated.map((item) => ({
            id: item.id,
            label: `${item.taskKey} ${item.title}`,
            item,
          }))}
        />
      )}
      <ul>
        {items.map((item) => (
          <li key={item.id} className="text-sm">
            <Link to={`/tasks/${item.taskKey}`}>
              {item.taskKey} {item.title}
            </Link>{" "}
            · {item.projectName} · {t("tasks.grouping.progress", item)}
            {item.keyResultPercent !== null &&
              ` · ${t("tasks.okr.percent", { percent: item.keyResultPercent })}`}
          </li>
        ))}
      </ul>
      {!items.length && <p>{t("tasks.schedule.noEpics")}</p>}
    </section>
  );
}

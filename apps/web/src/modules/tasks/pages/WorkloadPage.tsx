import type { TaskWorkload } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { getWorkload } from "../api";
import { WorkloadTable } from "../components/WorkloadTable";
import { useAction } from "../hooks/useAction";

const shift = (date: string, weeks: number) =>
  new Date(Date.parse(date) + weeks * 7 * 86_400_000).toISOString().slice(0, 10);

/** Planned hours against capacity, person by week. */
export function WorkloadPage() {
  const { t } = useTranslation();
  const run = useAction();
  const [from, setFrom] = useState<string | undefined>();
  const [data, setData] = useState<TaskWorkload | null>(null);
  useEffect(() => {
    void run(async () => setData(await getWorkload(from)));
  }, [from, run]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/tasks" className="flex items-center gap-1 text-sm">
        <ArrowLeft size={14} aria-hidden="true" /> {t("tasks.timesheets.back")}
      </Link>
      <h1>{t("tasks.workload.title")}</h1>
      <p className="text-sm">{t("tasks.workload.help")}</p>
      {data && (
        <>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label={t("tasks.workload.earlier")}
              onClick={() => setFrom(shift(data.weeks[0], -data.weeks.length))}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label={t("tasks.workload.later")}
              onClick={() => setFrom(shift(data.weeks[0], data.weeks.length))}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </Button>
          </div>
          {data.people.length ? (
            <WorkloadTable data={data} />
          ) : (
            <p>{t("tasks.workload.none")}</p>
          )}
        </>
      )}
    </section>
  );
}

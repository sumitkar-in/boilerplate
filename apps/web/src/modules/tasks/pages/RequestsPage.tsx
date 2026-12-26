import { Select } from "@boilerplate/ui-common";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { listProjects } from "../api";
import type { TaskProject } from "../api/types";
import { RequestForm } from "../components/RequestForm";
import { RequestTable } from "../components/RequestTable";
import { useAction } from "../hooks/useAction";

export function RequestsPage() {
  const { t } = useTranslation();
  const run = useAction();
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const [queue, setQueue] = useState("");
  const [sent, setSent] = useState(0);
  useEffect(() => {
    void run(async () => setProjects(await listProjects()));
  }, [run]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/tasks" className="flex items-center gap-1 text-sm">
        <ArrowLeft size={14} aria-hidden="true" /> {t("tasks.timesheets.back")}
      </Link>
      <h1>{t("tasks.requests.title")}</h1>
      <p className="text-sm">{t("tasks.requests.help")}</p>
      <RequestForm projects={projects} onSent={() => setSent((n) => n + 1)} />
      <Select
        label={t("tasks.requests.view")}
        value={queue}
        options={[
          { value: "", label: t("tasks.requests.mine") },
          ...projects.map((p) => ({
            value: p.id,
            label: `${t("tasks.requests.queue")}: ${p.name}`,
          })),
        ]}
        onChange={(event) => setQueue(event.target.value)}
      />
      <RequestTable key={`${queue}-${sent}`} projectId={queue} />
    </section>
  );
}

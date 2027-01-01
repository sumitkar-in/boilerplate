import { useBusy } from "../hooks/useBusy";
import { TASK_SLA_MAX_HOURS, type TaskSla } from "@boilerplate/contracts";
import { Button, Input, useToast } from "@boilerplate/ui-common";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getSla, saveSla } from "../api";
import { useAction } from "../hooks/useAction";

const hours = (value: string) => (value ? Number(value) : null);

/** The targets of one project's queue. */
export function SlaForm({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const { showToast } = useToast();
  const [sla, setSla] = useState<TaskSla | null>(null);
  useEffect(() => {
    getSla(projectId).then(setSla, () => setSla(null));
  }, [projectId]);
  if (!sla) return null;
  const field = (name: keyof TaskSla) => (
    <Input
      label={t(`tasks.sla.${name}`)}
      type="number"
      min={1}
      max={TASK_SLA_MAX_HOURS}
      value={sla[name] ?? ""}
      onChange={(e) => setSla({ ...sla, [name]: hours(e.target.value) })}
    />
  );

  return (
    <form
      className="card flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void once(() =>
          run(() => saveSla(projectId, sla)).then(
            (ok) => ok && showToast(t("tasks.sla.saved"), "success"),
          ),
        );
      }}
    >
      <p className="w-full text-sm">{t("tasks.sla.help")}</p>
      {field("decisionHours")}
      {field("finishHours")}
      <Button type="submit" size="sm" disabled={busy}>
        {t("tasks.sla.save")}
      </Button>
    </form>
  );
}

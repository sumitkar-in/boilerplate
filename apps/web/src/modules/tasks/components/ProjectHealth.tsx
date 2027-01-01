import { useBusy } from "../hooks/useBusy";
import {
  TASK_PROJECT_HEALTH,
  TASK_UPDATE_LIMITS,
  type TaskProjectHealth,
  type TaskProjectUpdates,
} from "@boilerplate/contracts";
import { Button, Modal, Select, Textarea } from "@boilerplate/ui-common";
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { addProjectUpdate, listProjectUpdates } from "../api";
import { useAction } from "../hooks/useAction";
import { formatDateTime } from "./format";

const ICONS: Record<TaskProjectHealth, LucideIcon> = {
  on_track: CircleCheck,
  at_risk: CircleAlert,
  off_track: CircleX,
};

const NONE: TaskProjectUpdates = { canPost: false, rows: [] };

/** The project's latest reported health, opening its status updates. */
export function ProjectHealth({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [data, setData] = useState<TaskProjectUpdates>(NONE);
  const [open, setOpen] = useState(false);
  const [health, setHealth] = useState<TaskProjectHealth>("on_track");
  const [body, setBody] = useState("");
  const reload = useCallback(async () => {
    await run(async () => setData(await listProjectUpdates(projectId)));
  }, [projectId, run]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  const { rows, canPost } = data;
  const latest = rows[0];
  const Icon = latest ? ICONS[latest.health] : CircleDashed;

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Icon size={14} aria-hidden="true" />{" "}
        {latest
          ? t(`tasks.health.${latest.health}`)
          : t("tasks.health.updates")}
      </Button>
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={t("tasks.health.updates")}
      >
        {canPost && (
          <div className="flex flex-col gap-2">
            <Select
              label={t("tasks.health.label")}
              value={health}
              options={TASK_PROJECT_HEALTH.map((value) => ({
                value,
                label: t(`tasks.health.${value}`),
              }))}
              onChange={(e) => setHealth(e.target.value as TaskProjectHealth)}
            />
            <Textarea
              label={t("tasks.health.update")}
              rows={3}
              maxLength={TASK_UPDATE_LIMITS.body}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <Button
              variant="primary"
              size="sm"
              disabled={busy || !body.trim()}
              onClick={() =>
                void once(() =>
                  run(() => addProjectUpdate(projectId, { health, body })).then(
                    (ok) => {
                      if (!ok) return;
                      setBody("");
                      void reload();
                    },
                  ),
                )
              }
            >
              {t("tasks.health.post")}
            </Button>
          </div>
        )}
        {!rows.length && <p>{t("tasks.health.none")}</p>}
        {rows.map((row) => (
          <article key={row.id} className="mt-2">
            <small>
              <strong>{t(`tasks.health.${row.health}`)}</strong> ·{" "}
              {row.authorName} · {formatDateTime(row.createdAt)}
            </small>
            <p className="whitespace-pre-wrap">{row.body}</p>
          </article>
        ))}
      </Modal>
    </>
  );
}

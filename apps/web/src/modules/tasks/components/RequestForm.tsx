import { useBusy } from "../hooks/useBusy";
import { TASK_REQUEST_LIMITS } from "@boilerplate/contracts";
import { Button, Input, Select, Textarea, useToast } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createRequest } from "../api";
import type { TaskProject } from "../api/types";
import { useAction } from "../hooks/useAction";

export function RequestForm({
  projects,
  onSent,
}: {
  projects: TaskProject[];
  onSent: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const { showToast } = useToast();
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");

  return (
    <form
      className="card flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void once(() =>
          run(() => createRequest({ projectId, title, details })).then((ok) => {
            if (!ok) return;
            setTitle("");
            setDetails("");
            showToast(t("tasks.requests.sent"), "success");
            onSent();
          }),
        );
      }}
    >
      <Select
        label={t("tasks.requests.project")}
        required
        value={projectId}
        options={[
          { value: "", label: t("tasks.requests.pick") },
          ...projects
            .filter((p) => !p.archivedAt)
            .map((p) => ({ value: p.id, label: p.name })),
        ]}
        onChange={(event) => setProjectId(event.target.value)}
      />
      <Input
        label={t("tasks.requests.subject")}
        required
        maxLength={TASK_REQUEST_LIMITS.title}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <Textarea
        label={t("tasks.requests.details")}
        rows={3}
        maxLength={TASK_REQUEST_LIMITS.details}
        value={details}
        onChange={(event) => setDetails(event.target.value)}
      />
      <div>
        <Button type="submit" size="sm" disabled={busy}>
          {t("tasks.requests.send")}
        </Button>
      </div>
    </form>
  );
}

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData } from "@boilerplate/ui-common";
import { apiListMembers } from "../../../core/api-client";
import { updateTask, type Task } from "../api/onboarding";
import type { OnboardingJourneyStatus } from "@boilerplate/contracts";
import { field, picker } from "./fields";
import { FormModal, type FormSpec } from "./FormModal";
import { Line, Section } from "./Section";
import { useAct } from "./useAct";

const members = () =>
  apiListMembers({ status: "active", limit: 500 }).then((r) =>
    r.rows.map((m) => ({ id: m.userId, name: m.fullName || m.email })),
  );

export function JourneyTasks({
  tasks,
  journeyStatus,
  onChanged,
}: {
  journeyStatus: OnboardingJourneyStatus;
  tasks: Task[];
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [form, setForm] = useState<FormSpec | null>(null);
  const people = useAsyncData(members, t("onboarding.loadFailed"));

  const edit = (task: Task): FormSpec => ({
    title: task.title,
    fields: [
      {
        ...picker("assigneeUserId", t("onboarding.assignee"), people.data ?? []),
        required: false,
      },
      field("startsAt", t("onboarding.startsAt"), { type: "datetime-local" }),
    ],
    initial: {
      assigneeUserId: task.assigneeUserId ?? "",
      startsAt: task.startsAt ? toLocal(task.startsAt) : "",
    },
    submit: ({ assigneeUserId, startsAt }) =>
      updateTask(task.id, {
        assigneeUserId,
        startsAt: startsAt ? new Date(String(startsAt)).toISOString() : startsAt,
      }),
  });
  const set = (task: Task, status: string) =>
    void act(() => updateTask(task.id, { status })).then(onChanged);

  return (
    <Section title={t("onboarding.mine.tasks")}>
      <ul>
        {tasks.map((task) => (
          <Line
            key={task.id}
            title={task.title}
            detail={[
              t(`onboarding.assignees.${task.assignedTo}`),
              people.data?.find((p) => p.id === task.assigneeUserId)?.name,
              t("onboarding.due", { date: task.dueOn }),
              t(`onboarding.taskStatuses.${task.status}`),
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            {/* A closed onboarding only lets its optional steps change. */}
            {(journeyStatus === "active" ||
              (journeyStatus === "completed" && !task.isRequired)) && (
              <>
            <Button size="sm" variant="ghost" onClick={() => setForm(edit(task))}>
              {t("onboarding.assign")}
            </Button>
            {task.status === "pending" ? (
              <>
                <Button size="sm" variant="ghost" onClick={() => set(task, "skipped")}>
                  {t("onboarding.skip")}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => set(task, "done")}>
                  {t("onboarding.markDone")}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => set(task, "pending")}>
                {t("onboarding.reopen")}
              </Button>
            )}
              </>
            )}
          </Line>
        ))}
      </ul>
      {form && (
        <FormModal form={form} onClose={() => setForm(null)} onDone={onChanged} />
      )}
    </Section>
  );
}

/** An ISO time as the value a datetime-local input takes. */
function toLocal(iso: string) {
  const date = new Date(iso);
  const shifted = date.getTime() - date.getTimezoneOffset() * 60_000;
  return new Date(shifted).toISOString().slice(0, 16);
}

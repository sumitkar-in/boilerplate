import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useTenant } from "@boilerplate/ui-common";
import { apiListMembers } from "../../../core/api-client";
import { updateTask, type Task } from "../api/onboarding";
import type { OnboardingJourneyStatus } from "@boilerplate/contracts";
import { assignForm } from "./assignForm";
import { FormModal, type FormSpec } from "./FormModal";
import { Line, Section } from "./Section";
import { SessionModal } from "./SessionModal";
import { useAct } from "./useAct";

const members = () =>
  apiListMembers({ status: "active", limit: 500 }).then((r) =>
    r.rows.map((m) => ({ id: m.userId, name: m.fullName || m.email })),
  );

export function JourneyTasks({
  tasks,
  journeyStatus,
  joinerUserId,
  onChanged,
}: {
  /** Always invited to sessions, so not offered in the list. */
  joinerUserId: string | null;
  journeyStatus: OnboardingJourneyStatus;
  tasks: Task[];
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [form, setForm] = useState<FormSpec | null>(null);
  const [session, setSession] = useState<Task | null>(null);
  const { enabledFeatureKeys } = useTenant();
  const hasSession = (task: Task) =>
    task.kind === "induction" && enabledFeatureKeys.has("calendar");
  const people = useAsyncData(members, t("onboarding.loadFailed"));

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
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setForm(
                      assignForm(t, task, people.data ?? [], !hasSession(task)),
                    )
                  }
                >
                  {t("onboarding.assign")}
                </Button>
                {hasSession(task) && task.status === "pending" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSession(task)}
                  >
                    {t("onboarding.session.schedule")}
                  </Button>
                )}
                {task.status === "pending" ? (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => set(task, "skipped")}
                    >
                      {t("onboarding.skip")}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => set(task, "done")}
                    >
                      {t("onboarding.markDone")}
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => set(task, "pending")}
                  >
                    {t("onboarding.reopen")}
                  </Button>
                )}
              </>
            )}
          </Line>
        ))}
      </ul>
      {session && (
        <SessionModal
          task={session}
          people={(people.data ?? []).filter((p) => p.id !== joinerUserId)}
          onClose={() => setSession(null)}
          onDone={onChanged}
        />
      )}
      {form && (
        <FormModal
          form={form}
          onClose={() => setForm(null)}
          onDone={onChanged}
        />
      )}
    </Section>
  );
}

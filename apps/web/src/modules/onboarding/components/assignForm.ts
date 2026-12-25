import { updateTask, type Task } from "../api/onboarding";
import { field, picker } from "./fields";
import type { FormSpec } from "./FormModal";

/** Who a step is with and, unless a calendar session sets it, when. */
export const assignForm = (
  t: (key: string) => string,
  task: Task,
  people: { id: string; name: string }[],
  withTime: boolean,
): FormSpec => ({
  title: task.title,
  fields: [
    {
      ...picker("assigneeUserId", t("onboarding.assignee"), people),
      required: false,
    },
    ...(withTime
      ? [
          field("startsAt", t("onboarding.startsAt"), {
            type: "datetime-local" as const,
          }),
        ]
      : []),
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

/** An ISO time as the value a datetime-local input takes. */
function toLocal(iso: string) {
  const date = new Date(iso);
  const shifted = date.getTime() - date.getTimezoneOffset() * 60_000;
  return new Date(shifted).toISOString().slice(0, 16);
}

import type { TaskHints } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { Lightbulb, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getHints, type TaskInput } from "../api";

const WAIT_MS = 500;
const MIN_TITLE = 4;

/** Warns of likely duplicates of the title being typed, and offers what related tasks used. */
export function TaskHintsPanel({
  projectId,
  title,
  people,
  assigneeIds,
  onUse,
}: {
  projectId: string;
  title: string;
  people: { id: string; label: string }[];
  /** Already chosen; a suggestion adds to them. */
  assigneeIds: string[];
  onUse: (patch: TaskInput) => void;
}) {
  const { t } = useTranslation();
  const [hints, setHints] = useState<TaskHints | null>(null);
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      if (title.trim().length < MIN_TITLE) return setHints(null);
      // Help only: a failure here must not get in the way of writing the task.
      getHints(projectId, title.trim())
        .then((found) => !stale && setHints(found))
        .catch(() => !stale && setHints(null));
    }, WAIT_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [projectId, title]);

  if (!hints) return null;
  const { priority, assigneeId, dueDate, basedOn } = hints.suggestion;
  const person = people.find((p) => p.id === assigneeId);
  const offers = [
    priority && {
      label: t(`tasks.priority.${priority}`),
      patch: { priority },
    },
    person && {
      label: person.label,
      patch: { assigneeIds: [...new Set([...assigneeIds, person.id])] },
    },
    dueDate && { label: dueDate, patch: { dueDate } },
  ].filter((offer) => !!offer);

  return (
    <div className="flex flex-col gap-1 text-sm">
      {hints.similar.length > 0 && (
        <div role="status">
          <TriangleAlert size={13} aria-hidden="true" className="inline" />{" "}
          {t("tasks.hints.similar")}
          <ul>
            {hints.similar.map((item) => (
              <li key={item.id}>
                <a href={`/tasks/${item.taskKey}`} target="_blank" rel="noreferrer">
                  {item.taskKey} {item.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {offers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Lightbulb size={13} aria-hidden="true" />
          {t("tasks.hints.suggested", { count: basedOn })}
          {offers.map((offer) => (
            <Button
              key={offer.label}
              variant="outline"
              size="sm"
              onClick={() => onUse(offer.patch)}
            >
              {offer.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

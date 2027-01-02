import {
  TASK_KEY_RESULT_LIMITS,
  type TaskKeyResult,
} from "@boilerplate/contracts";
import { Button, Input } from "@boilerplate/ui-common";
import { X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  addKeyResult,
  listKeyResults,
  removeKeyResult,
  updateKeyResult,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { useBusy } from "../../hooks/useBusy";
import { useConfirm } from "../../hooks/useConfirm";

const EMPTY = { title: "", start: "0", target: "100" };

function Row({
  taskId,
  result,
  reload,
}: {
  taskId: string;
  result: TaskKeyResult;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { ask, dialog } = useConfirm();
  const save = (current: number) => {
    const { title, start, target } = result;
    void run(() =>
      updateKeyResult(taskId, result.id, { title, start, target, current }),
    ).then(reload);
  };
  return (
    <li className="flex flex-wrap items-center gap-2">
      {dialog}
      <span>{result.title}</span>
      <progress max={100} value={result.percent} aria-label={result.title} />
      <small>
        {t("tasks.okr.percent", { percent: result.percent })} ({result.start} →{" "}
        {result.target})
      </small>
      <input
        type="number"
        step="any"
        className="w-28"
        aria-label={`${t("tasks.okr.current")}: ${result.title}`}
        key={result.current}
        defaultValue={result.current}
        onBlur={(event) => {
          const value = event.target.valueAsNumber;
          if (Number.isFinite(value) && value !== result.current) save(value);
        }}
      />
      <button
        type="button"
        aria-label={`${t("tasks.delete")}: ${result.title}`}
        onClick={() =>
          ask(t("tasks.confirm.item", { name: result.title }), () =>
            run(() => removeKeyResult(taskId, result.id)).then(reload),
          )
        }
      >
        <X size={13} aria-hidden="true" />
      </button>
    </li>
  );
}

/** The measures of a goal. */
export function KeyResults({ taskId }: { taskId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [results, setResults] = useState<TaskKeyResult[]>([]);
  const [draft, setDraft] = useState(EMPTY);
  const load = useCallback(async () => {
    await run(async () => setResults(await listKeyResults(taskId)));
  }, [taskId, run]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  const field = (name: keyof typeof EMPTY, type: string) => (
    <Input
      label={t(`tasks.okr.${name}`)}
      type={type}
      step="any"
      required
      maxLength={TASK_KEY_RESULT_LIMITS.title}
      value={draft[name]}
      onChange={(event) =>
        setDraft((d) => ({ ...d, [name]: event.target.value }))
      }
    />
  );

  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.okr.results")}</h2>
      <ul>
        {results.map((result) => (
          <Row key={result.id} taskId={taskId} result={result} reload={load} />
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const start = Number(draft.start);
          void once(() =>
            run(() =>
              addKeyResult(taskId, {
                title: draft.title,
                start,
                target: Number(draft.target),
                current: start,
              }),
            ).then((ok) => {
              if (!ok) return;
              setDraft(EMPTY);
              void load();
            }),
          );
        }}
      >
        {field("title", "text")}
        {field("start", "number")}
        {field("target", "number")}
        <Button type="submit" variant="outline" size="sm" disabled={busy}>
          {t("tasks.okr.add")}
        </Button>
      </form>
    </section>
  );
}

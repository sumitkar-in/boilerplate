import {
  TASK_INPUT_LIMITS,
  DOCUMENTS_FEATURE_KEY,
  type TaskDocumentLink,
} from "@boilerplate/contracts";
import { Button, Input, useTenant } from "@boilerplate/ui-common";
import { FileText, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  linkDocument,
  listTaskDocuments,
  searchPages,
  unlinkDocument,
} from "../../api";
import { useAction } from "../../hooks/useAction";

function Panel({ taskId }: { taskId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const [linked, setLinked] = useState<TaskDocumentLink[]>([]);
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<{ id: string; title: string }[] | null>(
    null,
  );
  const load = useCallback(async () => {
    await run(async () => setLinked(await listTaskDocuments(taskId)));
  }, [taskId, run]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.documents.title")}</h2>
      {linked.map((page) => (
        <p key={page.id} className="flex items-center gap-2">
          <FileText size={13} aria-hidden="true" />
          <Link to={`/documents/${page.spaceKey}/${page.slug}`}>
            {page.title}
          </Link>
          <button
            type="button"
            aria-label={`${t("tasks.delete")}: ${page.title}`}
            onClick={() =>
              void run(() => unlinkDocument(taskId, page.id)).then(load)
            }
          >
            <X size={13} aria-hidden="true" />
          </button>
        </p>
      ))}
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => setFound((await searchPages(search)).rows));
        }}
      >
        <Input
          label={t("tasks.documents.search")}
          maxLength={TASK_INPUT_LIMITS.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Button type="submit" variant="outline" size="sm">
          {t("tasks.search")}
        </Button>
      </form>
      {found && !found.length && <p>{t("tasks.documents.none")}</p>}
      {found?.map((page) => (
        <div key={page.id}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              void run(() => linkDocument(taskId, page.id)).then((ok) => {
                if (!ok) return;
                setFound(null);
                setSearch("");
                void load();
              })
            }
          >
            {t("tasks.documents.link", { title: page.title })}
          </Button>
        </div>
      ))}
    </section>
  );
}

export function Documents({ taskId }: { taskId: string }) {
  const { enabledFeatureKeys } = useTenant();
  return enabledFeatureKeys.has(DOCUMENTS_FEATURE_KEY) ? (
    <Panel key={taskId} taskId={taskId} />
  ) : null;
}

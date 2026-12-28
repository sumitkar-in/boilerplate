import type { TaskPortfolio } from "@boilerplate/contracts";
import {
  Button,
  useAccess,
  ConfirmDialog,
} from "@boilerplate/ui-common";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  deletePortfolio,
  listPortfolios,
  listProjects,
  type TaskProject,
} from "../api";
import { PortfolioForm } from "../components/PortfolioForm";
import { PortfolioTable } from "../components/PortfolioTable";
import { useAction } from "../hooks/useAction";

/** Progress and health of groups of projects. */
export function PortfoliosPage() {
  const { t } = useTranslation();
  const run = useAction();
  const { isAdmin } = useAccess();
  const [rows, setRows] = useState<TaskPortfolio[] | null>(null);
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const [editing, setEditing] = useState<TaskPortfolio | "new" | null>(null);
  const [removing, setRemoving] = useState<TaskPortfolio | null>(null);
  const load = useCallback(async () => {
    await run(async () => {
      setRows(await listPortfolios());
      setProjects(await listProjects());
    });
  }, [run]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/tasks" className="flex items-center gap-1 text-sm">
        <ArrowLeft size={14} aria-hidden="true" /> {t("tasks.timesheets.back")}
      </Link>
      <h1>{t("tasks.portfolio.title")}</h1>
      {isAdmin && (
        <div>
          <Button variant="primary" size="sm" onClick={() => setEditing("new")}>
            <Plus size={14} aria-hidden="true" /> {t("tasks.portfolio.new")}
          </Button>
        </div>
      )}
      {rows && !rows.length && <p>{t("tasks.portfolio.none")}</p>}
      {rows?.map((portfolio) => (
        <article key={portfolio.id} className="card flex flex-col gap-2">
          <header className="flex items-center gap-2">
            <h2>{portfolio.name}</h2>
            {isAdmin && (
              <>
                <button
                  type="button"
                  aria-label={`${t("tasks.portfolio.edit")}: ${portfolio.name}`}
                  onClick={() => setEditing(portfolio)}
                >
                  <Pencil size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`${t("tasks.delete")}: ${portfolio.name}`}
                  onClick={() => setRemoving(portfolio)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </>
            )}
          </header>
          <p>{portfolio.description}</p>
          <PortfolioTable projects={portfolio.projects} />
        </article>
      ))}
      <ConfirmDialog
        danger
        isOpen={!!removing}
        title={`${t("tasks.delete")}: ${removing?.name ?? ""}`}
        message={t("tasks.portfolio.confirm")}
        confirmLabel={t("tasks.delete")}
        cancelLabel={t("tasks.cancel")}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const id = removing!.id;
          setRemoving(null);
          void run(() => deletePortfolio(id)).then(load);
        }}
      />
      {editing && (
        <PortfolioForm
          portfolio={editing === "new" ? null : editing}
          projects={projects}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </section>
  );
}

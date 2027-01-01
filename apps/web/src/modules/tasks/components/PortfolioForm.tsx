import { useBusy } from "../hooks/useBusy";
import {
  TASK_PORTFOLIO_LIMITS,
  type TaskPortfolio,
} from "@boilerplate/contracts";
import { Button, Input, Modal } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { savePortfolio, type TaskProject } from "../api";
import { useAction } from "../hooks/useAction";

export function PortfolioForm({
  portfolio,
  projects,
  onClose,
  onSaved,
}: {
  portfolio: TaskPortfolio | null;
  projects: TaskProject[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [name, setName] = useState(portfolio?.name ?? "");
  const [description, setDescription] = useState(portfolio?.description ?? "");
  const [chosen, setChosen] = useState(
    new Set(portfolio?.projects.map((p) => p.id)),
  );
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t(portfolio ? "tasks.portfolio.edit" : "tasks.portfolio.new")}
    >
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void once(() =>
            run(() =>
              savePortfolio(portfolio?.id ?? null, {
                name,
                description,
                projectIds: [...chosen],
              }),
            ).then((ok) => ok && onSaved()),
          );
        }}
      >
        <Input
          label={t("tasks.portfolio.name")}
          required
          maxLength={TASK_PORTFOLIO_LIMITS.name}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Input
          label={t("tasks.portfolio.description")}
          maxLength={TASK_PORTFOLIO_LIMITS.description}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <fieldset className="max-h-60 overflow-auto">
          <legend>{t("tasks.project.list")}</legend>
          {projects.map((project) => (
            <label key={project.id} className="checkbox-row">
              <input
                type="checkbox"
                checked={chosen.has(project.id)}
                onChange={() => toggle(project.id)}
              />
              {project.name}
            </label>
          ))}
        </fieldset>
        <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
          {t("tasks.portfolio.save")}
        </Button>
      </form>
    </Modal>
  );
}

import { useConfirm } from "../hooks/useConfirm";
import type { TaskForm } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  publishForm,
  removeForm,
  unpublishForm,
  updateForm,
} from "../api/forms";
import { useAction } from "../hooks/useAction";

export function FormRow({
  form,
  onChanged,
}: {
  form: TaskForm;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { ask, dialog } = useConfirm();
  const [link, setLink] = useState<string | null>(null);
  const act = (work: () => Promise<unknown>) =>
    void run(work).then((ok) => ok && onChanged());
  const { name, intro, questions, enabled } = form;
  // Anyone already holding the link loses it, so replacing or removing it is asked about.
  const share = () => {
    const make = () =>
      act(async () => {
        const { path } = await publishForm(form.id);
        setLink(`${window.location.origin}${path}`);
      });
    if (form.hasPublicLink)
      ask(t("tasks.confirm.newLink"), make, t("tasks.forms.newLink"));
    else make();
  };
  const unshare = () =>
    ask(
      t("tasks.confirm.stopLink"),
      () => {
        setLink(null);
        act(() => unpublishForm(form.id));
      },
      t("tasks.forms.stopLink"),
    );

  return (
    <li className="flex flex-col gap-1">
      {dialog}
      <div className="flex flex-wrap items-center gap-2">
        <strong>{name}</strong>
        <label className="checkbox-row">
          <input
            type="checkbox"
            aria-label={`${t("tasks.forms.open")}: ${name}`}
            checked={enabled}
            onChange={(e) =>
              act(() =>
                updateForm(form.id, {
                  name,
                  intro,
                  questions,
                  enabled: e.target.checked,
                }),
              )
            }
          />
          <span>{t("tasks.forms.open")}</span>
        </label>
        <Button size="sm" variant="outline" onClick={share}>
          {t(
            form.hasPublicLink ? "tasks.forms.newLink" : "tasks.forms.makeLink",
          )}
        </Button>
        {form.hasPublicLink && (
          <Button size="sm" variant="outline" onClick={unshare}>
            {t("tasks.forms.stopLink")}
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          aria-label={`${t("tasks.delete")}: ${name}`}
          onClick={() =>
            ask(t("tasks.confirm.item", { name }), () =>
              act(() => removeForm(form.id)),
            )
          }
        >
          {t("tasks.delete")}
        </Button>
      </div>
      {link && (
        <label className="text-sm">
          {t("tasks.forms.linkOnce")}
          <input
            className="w-full"
            readOnly
            value={link}
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
    </li>
  );
}

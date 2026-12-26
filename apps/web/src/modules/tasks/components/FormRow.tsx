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
  const [link, setLink] = useState<string | null>(null);
  const act = (work: () => Promise<unknown>) =>
    void run(work).then((ok) => ok && onChanged());
  const { name, intro, questions, enabled } = form;

  return (
    <li className="flex flex-col gap-1">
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
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            act(async () => {
              const { path } = await publishForm(form.id);
              setLink(`${window.location.origin}${path}`);
            })
          }
        >
          {t(
            form.hasPublicLink ? "tasks.forms.newLink" : "tasks.forms.makeLink",
          )}
        </Button>
        {form.hasPublicLink && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setLink(null);
              act(() => unpublishForm(form.id));
            }}
          >
            {t("tasks.forms.stopLink")}
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          aria-label={`${t("tasks.delete")}: ${name}`}
          onClick={() => act(() => removeForm(form.id))}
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

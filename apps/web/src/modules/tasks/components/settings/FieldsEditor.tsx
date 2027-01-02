import { useBusy } from "../../hooks/useBusy";
import { useConfirm } from "../../hooks/useConfirm";
import {
  TASK_CUSTOM_FIELD_TYPES,
  TASK_INPUT_LIMITS,
} from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { deleteField, saveField, type TaskCustomField } from "../../api";
import { useAction } from "../../hooks/useAction";

const EMPTY = { id: "", label: "", type: "text" as const, options: "" };

export function FieldsEditor({
  projectId,
  fields,
  onChanged,
}: {
  projectId: string;
  fields: TaskCustomField[];
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const { ask, dialog } = useConfirm();
  const [draft, setDraft] = useState<{
    id: string;
    label: string;
    type: TaskCustomField["type"];
    options: string;
  }>(EMPTY);

  async function save() {
    const ok = await run(() =>
      saveField(draft.id || null, projectId, {
        label: draft.label,
        type: draft.type,
        options: draft.options.split(",").map((o) => o.trim()).filter(Boolean),
      }),
    );
    if (ok) {
      setDraft(EMPTY);
      onChanged();
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3>{t("tasks.project.customFields")}</h3>
      {dialog}
      {fields.map((field) => (
        <div key={field.id} className="flex items-center gap-2">
          <span>
            {field.label} <small>({t(`tasks.fieldType.${field.type}`)})</small>
          </span>
          <button
            type="button"
            aria-label={t("tasks.edit")}
            onClick={() => setDraft({ ...field, options: field.options.join(", ") })}
          >
            <Pencil size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t("tasks.delete")}
            onClick={() =>
              ask(t("tasks.confirm.field", { name: field.label }), () =>
                run(() => deleteField(field.id)).then(onChanged),
              )
            }
          >
            <Trash2 size={13} aria-hidden="true" />
          </button>
        </div>
      ))}
      <Input
        label={t("tasks.project.fieldLabel")}
        maxLength={TASK_INPUT_LIMITS.fieldLabel}
        value={draft.label}
        onChange={(e) => setDraft({ ...draft, label: e.target.value })}
      />
      <Select
        label={t("tasks.fields.type")}
        value={draft.type}
        options={TASK_CUSTOM_FIELD_TYPES.map((value) => ({
          value,
          label: t(`tasks.fieldType.${value}`),
        }))}
        onChange={(e) =>
          setDraft({ ...draft, type: e.target.value as TaskCustomField["type"] })
        }
      />
      {draft.type === "select" && (
        <Input
          label={t("tasks.project.options")}
          value={draft.options}
          onChange={(e) => setDraft({ ...draft, options: e.target.value })}
        />
      )}
      <Button
        variant="outline"
        disabled={busy || !draft.label.trim()}
        onClick={() => void once(() => save())}
      >
        {t(draft.id ? "tasks.save" : "tasks.add")}
      </Button>
    </div>
  );
}

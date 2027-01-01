import { Button, Select, useToast } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { removeStatus, type TaskStatusRow } from "../../api";
import { useAction } from "../../hooks/useAction";
import { useConfirm } from "../../hooks/useConfirm";

/** Deletes a status, moving its tasks to another one. */
export function RemoveStatus({
  status,
  others,
  onRemoved,
}: {
  status: TaskStatusRow;
  others: TaskStatusRow[];
  onRemoved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { ask, dialog } = useConfirm();
  const { showToast } = useToast();
  const [moveTo, setMoveTo] = useState("");
  const remove = async () => {
    await run(async () => {
      const { rulesOff } = await removeStatus(status.id, moveTo);
      if (rulesOff)
        showToast(t("tasks.statuses.rulesOff", { count: rulesOff }), "success");
    });
    await onRemoved();
  };

  return (
    <>
      {dialog}
      <Select
        label={t("tasks.statuses.moveTo")}
        value={moveTo}
        options={[
          { value: "", label: t("tasks.statuses.none") },
          ...others.map((s) => ({ value: s.key, label: s.name })),
        ]}
        onChange={(e) => setMoveTo(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        aria-label={`${t("tasks.delete")}: ${status.name}`}
        onClick={() =>
          ask(t("tasks.confirm.status", { name: status.name }), remove)
        }
      >
        <Trash2 size={14} aria-hidden="true" />
      </Button>
    </>
  );
}

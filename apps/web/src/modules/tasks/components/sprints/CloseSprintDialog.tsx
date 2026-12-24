import { Button, Modal, Select } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { closeSprint, type TaskSprint } from "../../api";
import { useAction } from "../../hooks/useAction";

export function CloseSprintDialog({
  sprint,
  others,
  onClose,
  onClosed,
}: {
  sprint: TaskSprint;
  others: TaskSprint[];
  onClose: () => void;
  onClosed: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const [target, setTarget] = useState("");

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("tasks.sprint.close")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("tasks.cancel")}
          </Button>
          <Button
            variant="primary"
            onClick={() =>
              void run(() => closeSprint(sprint.id, target || null)).then(
                (ok) => ok && onClosed(),
              )
            }
          >
            {t("tasks.sprint.close")}
          </Button>
        </>
      }
    >
      <Select
        label={t("tasks.sprint.carryOver")}
        value={target}
        options={[
          { value: "", label: t("tasks.backlog") },
          ...others
            .filter((s) => s.id !== sprint.id && s.status !== "closed")
            .map((s) => ({ value: s.id, label: s.name })),
        ]}
        onChange={(event) => setTarget(event.target.value)}
      />
    </Modal>
  );
}

import { TASK_SHORTCUTS } from "@boilerplate/contracts";
import { Modal } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";

export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal isOpen onClose={onClose} title={t("tasks.shortcuts.title")}>
      <dl className="flex flex-col gap-1">
        {Object.entries(TASK_SHORTCUTS).map(([key, name]) => (
          <div key={key} className="flex gap-3">
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{t(`tasks.shortcuts.${name}`)}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

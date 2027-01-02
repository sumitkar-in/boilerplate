import { ConfirmDialog } from "@boilerplate/ui-common";
import { createElement, useState } from "react";
import { useTranslation } from "react-i18next";

type Question = { message: string; label?: string; onYes: () => unknown };

/** `ask(message, work)` does the work only once it is confirmed. Render `dialog` somewhere in the component. */
export function useConfirm() {
  const { t } = useTranslation();
  const [question, setQuestion] = useState<Question | null>(null);
  return {
    ask: (message: string, onYes: () => unknown, label?: string) =>
      setQuestion({ message, label, onYes }),
    dialog: createElement(ConfirmDialog, {
      isOpen: question !== null,
      title: t("tasks.confirm.title"),
      message: question?.message ?? "",
      confirmLabel: question?.label ?? t("tasks.delete"),
      cancelLabel: t("tasks.cancel"),
      danger: true,
      onConfirm: () => {
        question?.onYes();
        setQuestion(null);
      },
      onCancel: () => setQuestion(null),
    }),
  };
}

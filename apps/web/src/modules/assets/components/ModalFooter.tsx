import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";

/** Cancel and one primary action: the footer of the asset dialogs. */
export function ModalFooter({
  onClose,
  disabled,
  onGo,
  label,
}: {
  onClose: () => void;
  disabled: boolean;
  onGo: () => void;
  label: string;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Button variant="ghost" onClick={onClose}>
        {t("assets.cancel")}
      </Button>
      <Button variant="primary" disabled={disabled} onClick={onGo}>
        {label}
      </Button>
    </>
  );
}

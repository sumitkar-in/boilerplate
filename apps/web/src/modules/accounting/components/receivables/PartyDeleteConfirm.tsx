import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@boilerplate/ui-common";
import type { Party } from "../../api/receivables";

type Props = {
  party: Party | null;
  onCancel: () => void;
  onConfirm: (id: string) => void;
};

/** Asks before a party and its sub-ledgers are deleted. */
export function PartyDeleteConfirm({ party, onCancel, onConfirm }: Props) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      isOpen={party !== null}
      title={t("accounting.parties.deleteTitle")}
      message={t("accounting.parties.deleteMessage", {
        name: party?.name ?? "",
      })}
      danger
      onCancel={onCancel}
      onConfirm={() => {
        if (party) onConfirm(party.id);
      }}
    />
  );
}

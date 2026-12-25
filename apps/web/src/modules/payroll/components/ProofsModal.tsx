import { useTranslation } from "react-i18next";
import { Modal, useAsyncData } from "@boilerplate/ui-common";
import { declarationOf, proofFile, type DeclarationRow } from "../api/self";
import { ProofList } from "./ProofList";

/** What the verifier reads before deciding. */
export function ProofsModal({
  row,
  onClose,
}: {
  row: DeclarationRow;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data } = useAsyncData(
    () => declarationOf(row.employeeId, row.taxYear),
    t("payroll.loadFailed"),
  );
  if (!data) return null;
  return (
    <Modal
      isOpen
      title={`${t("payroll.self.proofs")}: ${row.employeeName}`}
      onClose={onClose}
    >
      <ProofList declaration={data} file={proofFile} />
    </Modal>
  );
}

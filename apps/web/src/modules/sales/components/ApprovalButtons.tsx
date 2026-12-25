import { useTranslation } from "react-i18next";
import { Button, useAccess, useToast } from "@boilerplate/ui-common";
import { decideDocument, submitDocument, type SalesDocument } from "../api";

/** Sending a large document for approval, and deciding it. Nobody may decide their own. */
export function ApprovalButtons({
  doc,
  reload,
}: {
  doc: SalesDocument;
  reload: () => unknown;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite, canConfigure } = useAccess();
  const run = (action: Promise<unknown>) =>
    action
      .then(reload)
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("sales.failed"), "error"),
      );
  const request = doc.approvalRequestId;
  if (canWrite && (doc.approval === "needed" || doc.approval === "rejected"))
    return (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => void run(submitDocument(doc.id))}
      >
        {t("sales.sendForApproval")}
      </Button>
    );
  if (!canConfigure || doc.approval !== "pending" || !request) return null;
  return (
    <>
      {(["approve", "reject"] as const).map((decision) => (
        <Button
          key={decision}
          size="sm"
          variant="ghost"
          onClick={() => void run(decideDocument(request, decision))}
        >
          {t(`sales.${decision}`)}
        </Button>
      ))}
    </>
  );
}

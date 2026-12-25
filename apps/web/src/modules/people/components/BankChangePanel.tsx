import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { decideBankChange, getBankChange } from "../api/bank";
import type { HrIdentifier } from "../api/people";

/** A replacement of bank details that is waiting for a second person. */
export function BankChangePanel({
  employeeId,
  identifiers,
}: {
  employeeId: string;
  identifiers: HrIdentifier[];
}) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  // The server applies the outcome in the background, so say so instead of showing the old state as open.
  const [decided, setDecided] = useState(false);
  // Read again whenever the identifiers are: saving one may have held a change.
  const load = useCallback(
    () => getBankChange(employeeId),
    [employeeId, identifiers],
  );
  const { data, reload } = useAsyncData(load, t("people.loadFailed"));
  const change = data?.change;
  if (!change) return null;

  async function decide(decision: "approve" | "reject") {
    setBusy(true);
    try {
      await decideBankChange(change!.approvalId!, decision);
      showToast(t("people.bank.decided"), "success");
      setDecided(true);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4">
      <h3>{t("people.bank.title")}</h3>
      <ul>
        {change.values.map((v) => (
          <li key={v.kind}>
            {t(`people.identifierKinds.${v.kind}`)}: {v.from ?? "—"} → {v.to}
          </li>
        ))}
      </ul>
      <p>{t(decided ? "people.bank.applying" : "people.bank.note")}</p>
      {!decided && canConfigure && change.approvalId && (
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => void decide("approve")}>
            {t("people.bank.approve")}
          </Button>
          <Button disabled={busy} onClick={() => void decide("reject")}>
            {t("people.bank.reject")}
          </Button>
        </div>
      )}
    </div>
  );
}

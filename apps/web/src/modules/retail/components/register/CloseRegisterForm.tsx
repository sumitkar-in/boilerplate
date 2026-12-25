import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyDisplay,
  MoneyInput,
} from "@boilerplate/ui-common";
import { useOutbox } from "../../offline/useOutbox";
import { closeRegister, type RegisterTotals } from "../../api/register";

type Props = {
  sessionId: string;
  currency: string;
  totals: RegisterTotals;
  run: (job: () => Promise<unknown>) => Promise<void>;
};

const LINES = [
  "opening",
  "sales",
  "advances",
  "paidIn",
  "refunds",
  "paidOut",
  "expected",
] as const;

/** The day-end count against what should be in the drawer. */
export function CloseRegisterForm(p: Props) {
  const { t } = useTranslation();
  const [countedMinor, setCounted] = useState("0");
  const [note, setNote] = useState("");
  // Cash from a sale not yet sent is in the drawer but not in the books.
  const unsent = useOutbox().sales.length;
  return (
    <div className="flex max-w-md flex-col gap-3 [&_.ui-field]:mb-0">
      {LINES.map((line) => (
        <div key={line} className="flex justify-between">
          <span>{t(`retail.register.lines.${line}`)}</span>
          <MoneyDisplay minorUnits={p.totals[line]} currency={p.currency} />
        </div>
      ))}
      <MoneyInput
        label={t("retail.register.counted")}
        currency={p.currency}
        value={countedMinor}
        onChange={setCounted}
      />
      <Input
        label={t("retail.register.note")}
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
      />
      {unsent > 0 && (
        <p className="text-sm">{t("retail.offline.beforeClose")}</p>
      )}
      <Button
        variant="primary"
        disabled={unsent > 0}
        onClick={() =>
          void p.run(() =>
            closeRegister(p.sessionId, {
              countedMinor,
              ...(note.trim() ? { note: note.trim() } : {}),
            }),
          )
        }
      >
        {t("retail.register.close")}
      </Button>
    </div>
  );
}

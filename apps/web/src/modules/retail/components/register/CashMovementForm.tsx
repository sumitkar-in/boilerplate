import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyInput,
  SearchableSelect,
  useAsyncData,
} from "@boilerplate/ui-common";
import { ledgerRefs } from "../../api/refs";
import { moveCash } from "../../api/register";

type Props = {
  sessionId: string;
  currency: string;
  run: (job: () => Promise<unknown>) => Promise<void>;
};

export function CashMovementForm({ sessionId, currency, run }: Props) {
  const { t } = useTranslation();
  const { data: ledgers } = useAsyncData(ledgerRefs, t("retail.failed"));
  const [amountMinor, setAmount] = useState("0");
  const [ledgerId, setLedger] = useState("");
  const [reason, setReason] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const ready = amountMinor !== "0" && ledgerId && reason.trim();

  const move = (direction: "in" | "out") =>
    run(async () => {
      await moveCash(sessionId, {
        direction,
        amountMinor,
        ledgerId,
        reason: reason.trim(),
        idempotencyKey: `${key}:${direction}`,
      });
      setKey(crypto.randomUUID());
      setAmount("0");
      setReason("");
    });

  return (
    <div className="flex max-w-md flex-col gap-3 [&_.ui-field]:mb-0">
      <h3 className="font-semibold">{t("retail.register.movement")}</h3>
      <MoneyInput
        label={t("retail.total")}
        currency={currency}
        value={amountMinor}
        onChange={setAmount}
      />
      <SearchableSelect
        label={t("retail.register.against")}
        value={ledgerId}
        options={[
          { value: "", label: t("retail.choose") },
          ...(ledgers ?? []).map((l) => ({ value: l.id, label: l.name })),
        ]}
        onValueChange={setLedger}
      />
      <Input
        label={t("retail.register.reason")}
        value={reason}
        maxLength={255}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="flex gap-2">
        <Button
          variant="outline"
          disabled={!ready}
          onClick={() => void move("in")}
        >
          {t("retail.register.cashIn")}
        </Button>
        <Button
          variant="outline"
          disabled={!ready}
          onClick={() => void move("out")}
        >
          {t("retail.register.cashOut")}
        </Button>
      </div>
    </div>
  );
}

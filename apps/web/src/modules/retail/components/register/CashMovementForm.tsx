import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, MoneyInput } from "@boilerplate/ui-common";
import { moveCash } from "../../api/register";

type Props = {
  sessionId: string;
  currency: string;
  run: (job: () => Promise<unknown>) => Promise<void>;
};

export function CashMovementForm({ sessionId, currency, run }: Props) {
  const { t } = useTranslation();
  const [amountMinor, setAmount] = useState("0");
  const [reason, setReason] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const ready = amountMinor !== "0" && reason.trim();

  const move = (direction: "in" | "out") =>
    run(async () => {
      await moveCash(sessionId, {
        direction,
        amountMinor,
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
      <Input
        label={t("retail.register.reason")}
        value={reason}
        maxLength={255}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="flex max-md:flex-wrap gap-2">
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

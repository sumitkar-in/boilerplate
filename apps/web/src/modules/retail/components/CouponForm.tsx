import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Select } from "@boilerplate/ui-common";
import { addCoupon } from "../api/billing";

/** A coupon takes a percentage, or a fixed amount, off the whole bill. */
export function CouponForm({
  run,
}: {
  run: (job: Promise<unknown>) => unknown;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("");
  const [uses, setUses] = useState("");
  // Typed as a percentage or in whole currency; both are sent as hundredths (basis points, minor units).
  const hundredths = Math.round(Number(value) * 100);
  const add = () =>
    run(
      addCoupon({
        code,
        kind,
        ...(kind === "percent"
          ? { valueBp: hundredths }
          : { valueMinor: String(hundredths) }),
        ...(uses ? { maxUses: Number(uses) } : {}),
      }).then(() => setCode("")),
    );
  return (
    <div className="grid grid-cols-2 items-end gap-2 md:grid-cols-[1fr_1fr_8rem_8rem_auto]">
      <Input
        label={t("retail.billing.coupon")}
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <Select
        label={t("retail.billing.kind")}
        value={kind}
        options={[
          { value: "percent", label: t("retail.billing.percent") },
          { value: "amount", label: t("retail.billing.amount") },
        ]}
        onChange={(e) => setKind(e.target.value as "percent" | "amount")}
      />
      <Input
        label={t("retail.billing.value")}
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <Input
        label={t("retail.billing.maxUses")}
        inputMode="numeric"
        value={uses}
        onChange={(e) => setUses(e.target.value)}
      />
      <Button
        variant="outline"
        disabled={code.length < 2 || !(hundredths > 0)}
        onClick={() => void add()}
      >
        {t("retail.billing.add")}
      </Button>
    </div>
  );
}

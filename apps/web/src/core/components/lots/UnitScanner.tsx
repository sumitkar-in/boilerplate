import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Textarea } from "@boilerplate/ui-common";
import { parseUnits, type ItemTracking } from "../../lots";

type Props = {
  tracking: ItemTracking;
  onAdd: (units: Array<{ lotNo: string; imei2: string }>) => void;
};

/** Takes many serial or IMEI numbers at once: a scanner's Enter starts the next line, or paste a list. */
export function UnitScanner({ tracking, onAdd }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const units = parseUnits(text);
  return (
    <div className="flex flex-col items-start gap-2">
      <Textarea
        label={t(`lots.scan.${tracking === "imei" ? "imei" : "serial"}`)}
        value={text}
        rows={3}
        onChange={(e) => setText(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        disabled={units.length === 0}
        onClick={() => {
          onAdd(units);
          setText("");
        }}
      >
        {t("lots.scan.add", { count: units.length })}
      </Button>
    </div>
  );
}

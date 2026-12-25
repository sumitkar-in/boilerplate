import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScanLine } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import { scanBill, type Filled } from "../api/scanBill";

/** Fills the purchase form from a photo of the supplier's bill. The user checks it before saving. */
export function ScanBill({ onFilled }: { onFilled: (bill: Filled) => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [unmatched, setUnmatched] = useState<string[]>();
  const read = async (file: File) => {
    setBusy(true);
    try {
      const bill = await scanBill(file);
      setUnmatched(bill.unmatched);
      onFilled(bill);
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void read(file);
          e.target.value = "";
        }}
      />
      <div>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <ScanLine size={14} />{" "}
          {t(busy ? "retail.purchases.scanning" : "retail.purchases.scan")}
        </Button>
      </div>
      {unmatched && (
        <p className="text-sm">
          {t("retail.purchases.checkScan")}
          {unmatched.length > 0 &&
            ` ${t("retail.purchases.unmatched")} ${unmatched.join("; ")}`}
        </p>
      )}
    </div>
  );
}

import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, useToast } from "@boilerplate/ui-common";
import { runDepreciation } from "../api/assets";
import { money, today } from "./money";

/** Depreciates every asset in service through a day and posts it to the books. Runs only go forward. */
export function RunDepreciation({
  currency,
  onDone,
}: {
  currency: string | null;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ date: string; key: string } | null>(null);

  async function run() {
    setBusy(true);
    try {
      if (attempt.current?.date !== date)
        attempt.current = { date, key: `assets-run-${crypto.randomUUID()}` };
      const r = await runDepreciation(date, attempt.current.key);
      showToast(
        r.assets === 0
          ? t("assets.depreciation.nothing")
          : t("assets.depreciation.done", {
              n: r.assets,
              total: money(r.totalMinor, currency ?? "", i18n.language),
            }),
        "success",
      );
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("assets.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3 [&_.ui-field]:mb-0!">
      <div className="w-48">
        <Input
          label={t("assets.depreciation.periodEnd")}
          value={date}
          placeholder="YYYY-MM-DD"
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <Button variant="primary" disabled={busy} onClick={() => void run()}>
        {t("assets.depreciation.run")}
      </Button>
    </div>
  );
}

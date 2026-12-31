import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, useToast } from "@boilerplate/ui-common";
import {
  previewDepreciation,
  requestRun,
  runDepreciation,
} from "../api/assets";
import { money, today } from "./money";

/** Depreciates every asset in service through a day and posts it to the books. Runs only go forward. */
export function RunDepreciation({
  currency,
  needsApproval,
  onDone,
}: {
  currency: string | null;
  needsApproval?: boolean;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ date: string; key: string } | null>(null);

  const [shown, setShown] =
    useState<Awaited<ReturnType<typeof previewDepreciation>>>();

  async function preview() {
    try {
      setShown(
        await previewDepreciation(date, `preview-${crypto.randomUUID()}`),
      );
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("assets.loadFailed"),
        "error",
      );
    }
  }

  async function run() {
    setBusy(true);
    try {
      if (attempt.current?.date !== date)
        attempt.current = { date, key: `assets-run-${crypto.randomUUID()}` };
      if (needsApproval) {
        await requestRun(date, attempt.current.key);
        showToast(t("assets.depreciation.sent"), "success");
        attempt.current = null;
        setShown(undefined);
        onDone();
        return;
      }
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
      setShown(undefined);
      attempt.current = null;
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
      <div className="w-full md:w-48">
        <Input
          label={t("assets.depreciation.periodEnd")}
          value={date}
          placeholder="YYYY-MM-DD"
          onChange={(e) => {
            setDate(e.target.value);
            setShown(undefined);
          }}
        />
      </div>
      <Button variant="outline" disabled={busy} onClick={() => void preview()}>
        {t("assets.depreciation.preview")}
      </Button>
      <Button variant="primary" disabled={busy} onClick={() => void run()}>
        {needsApproval
          ? t("assets.depreciation.send")
          : t("assets.depreciation.run")}
      </Button>
      {shown && (
        <ul className="w-full text-sm">
          <li>
            {t("assets.depreciation.wouldBook")}{" "}
            {money(shown.totalMinor, currency ?? "", i18n.language)}
          </li>
          {shown.lines.map((l) => (
            <li key={l.assetNo}>
              {l.assetNo} {l.name}:{" "}
              {money(l.amountMinor, currency ?? "", i18n.language)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

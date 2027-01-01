import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Select, useToast } from "@boilerplate/ui-common";
import {
  choosePrinter,
  forgetPrinter,
  openDrawer,
  printerSetup,
  printerSupport,
  type PrinterSetup,
} from "../../printing/printer";

const COLUMNS = [32, 42, 48] as const;

/** The receipt printer and cash drawer plugged into this machine (Chrome or Edge). */
export function PrinterSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const support = printerSupport();
  const [saved, setSaved] = useState(printerSetup);
  const [draft, setDraft] = useState<PrinterSetup>(
    () =>
      printerSetup() ?? {
        kind: support.serial ? "serial" : "usb",
        columns: 42,
        baudRate: 9600,
      },
  );

  async function run(job: () => Promise<unknown>) {
    try {
      await job();
      setSaved(printerSetup());
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      showToast(
        message && message !== "printer" ? message : t("retail.printer.failed"),
        "error",
      );
    }
  }

  if (!support.serial && !support.usb)
    return <p className="text-sm">{t("retail.printer.unsupported")}</p>;

  return (
    <section className="flex max-w-md flex-col gap-3 [&_.ui-field]:mb-0">
      <h3 className="font-semibold">{t("retail.printer.title")}</h3>
      <Select
        label={t("retail.printer.connection")}
        value={draft.kind}
        options={[
          { value: "serial", label: t("retail.printer.serial") },
          { value: "usb", label: t("retail.printer.usb") },
        ]}
        onChange={(e) =>
          setDraft({ ...draft, kind: e.target.value as PrinterSetup["kind"] })
        }
      />
      <Select
        label={t("retail.printer.width")}
        value={String(draft.columns)}
        options={COLUMNS.map((n) => ({ value: String(n), label: String(n) }))}
        onChange={(e) =>
          setDraft({
            ...draft,
            columns: Number(e.target.value) as PrinterSetup["columns"],
          })
        }
      />
      <Button
        variant="outline"
        onClick={() => void run(() => choosePrinter(draft))}
      >
        {t("retail.printer.choose")}
      </Button>
      {saved && (
        <div className="flex max-md:flex-wrap gap-2">
          <Button variant="outline" onClick={() => void run(openDrawer)}>
            {t("retail.printer.drawer")}
          </Button>
          <Button
            variant="ghost"
            onClick={() => void run(async () => forgetPrinter())}
          >
            {t("retail.printer.forget")}
          </Button>
        </div>
      )}
    </section>
  );
}

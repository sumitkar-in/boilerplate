import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import {
  cancelIrn,
  getEinvoiceJson,
  submitEinvoice,
  type EinvoiceRow,
} from "../../api/einvoices";
import { saveFile } from "./gstPeriod";

export function useEinvoiceActions(reload: () => unknown) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const fail = (e: unknown) =>
    showToast(
      e instanceof Error ? e.message : t("accounting.loadFailed"),
      "error",
    );

  async function download(row: EinvoiceRow) {
    try {
      const json = await getEinvoiceJson(row.voucherId);
      saveFile(
        new Blob([JSON.stringify([json], null, 2)], {
          type: "application/json",
        }),
        `einvoice-${(row.documentNo ?? row.voucherId).replaceAll("/", "-")}.json`,
      );
    } catch (e) {
      fail(e);
    }
  }
  async function send(
    row: EinvoiceRow,
    body: Parameters<typeof submitEinvoice>[1],
  ) {
    try {
      await submitEinvoice(row.voucherId, body);
      showToast(t("accounting.einvoice.queued"), "success");
      await reload();
    } catch (e) {
      fail(e);
    }
  }
  async function cancel(
    row: EinvoiceRow,
    reasonCode: string,
    remarks: string,
  ) {
    try {
      await cancelIrn(row.voucherId, { reasonCode, remarks });
      showToast(t("accounting.einvoice.cancelled"), "success");
      await reload();
    } catch (e) {
      fail(e);
    }
  }
  return { download, send, cancel };
}

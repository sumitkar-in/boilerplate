import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useToast, localDay } from "@boilerplate/ui-common";
import { previewSeries } from "../api";

/** Shows the number the next voucher would get today; it never consumes a number. */
export function SeriesPreviewCell({ seriesId }: { seriesId: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [next, setNext] = useState<string | null>(null);
  async function show() {
    try {
      const today = localDay();
      setNext((await previewSeries(seriesId, today)).next);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    }
  }
  return next ? (
    <code>{next}</code>
  ) : (
    <Button variant="ghost" size="sm" onClick={() => void show()}>
      {t("accounting.voucherTypes.preview")}
    </Button>
  );
}

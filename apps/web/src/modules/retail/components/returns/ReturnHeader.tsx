import { useTranslation } from "react-i18next";
import { Input } from "@boilerplate/ui-common";
import type { useReturn } from "./useReturn";

/** When the goods came back, and why. */
export function ReturnHeader({
  draft,
}: {
  draft: ReturnType<typeof useReturn>;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-3">
      <Input
        label={t("retail.returns.date")}
        type="date"
        min={draft.source?.date}
        value={draft.date}
        onChange={(e) => draft.setDate(e.target.value)}
      />
      <Input
        label={t("retail.returns.reason")}
        value={draft.reason}
        onChange={(e) => draft.setReason(e.target.value)}
      />
    </div>
  );
}

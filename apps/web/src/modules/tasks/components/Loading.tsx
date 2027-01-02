import { Skeleton } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";

const WIDTHS = ["40%", "100%", "100%", "70%"];

/** Grey lines where something is about to appear. */
export function Loading() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("tasks.loading")}
      className="flex flex-col gap-3"
    >
      {WIDTHS.map((width, i) => (
        <Skeleton key={i} width={width} />
      ))}
    </div>
  );
}

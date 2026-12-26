import { useTranslation } from "react-i18next";
import { AdvancedDataTable, Button } from "@boilerplate/ui-common";
import type { ReviewRow } from "../api/reviews";

export function ReviewTable({
  rows,
  onOpen,
}: {
  rows: ReviewRow[];
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const col = (key: string, value: (r: ReviewRow) => string) => ({
    key,
    title: t(`performance.reviews.${key}`),
    getValue: value,
    filterable: false,
    sortable: false,
  });
  return (
    <AdvancedDataTable<ReviewRow>
      data={rows}
      rowKey={(r) => r.id}
      emptyMessage={t("performance.reviews.empty")}
      columns={[
        col("employee", (r) => r.employeeName),
        col("cycle", (r) => r.cycle),
        col("status", (r) => t(`performance.reviews.statuses.${r.status}`)),
        {
          ...col("open", () => ""),
          title: "",
          render: (r: ReviewRow) => (
            <Button size="sm" variant="ghost" onClick={() => onOpen(r.id)}>
              {t("performance.reviews.open")}
            </Button>
          ),
        },
      ]}
    />
  );
}

import { useTranslation } from "react-i18next";
import { AdvancedDataTable } from "@boilerplate/ui-common";
import { col } from "./col";

type Row = { key: string; label: string; count: number };

export function CountTable({ title, rows }: { title: string; rows: Row[] }) {
  const { t } = useTranslation();
  return (
    <div>
      <h3>{title}</h3>
      <AdvancedDataTable<Row>
        data={rows}
        rowKey={(r) => r.key}
        emptyMessage={t("people.org.empty")}
        columns={[
          col("label", title, (r: Row) => r.label),
          col("count", t("people.org.people"), (r: Row) => String(r.count)),
        ]}
      />
    </div>
  );
}

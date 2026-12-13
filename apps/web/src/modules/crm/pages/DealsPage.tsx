import { useTranslation } from "react-i18next";
import { MoneyDisplay, StatusPill } from "@boilerplate/ui-common";
import { dealsApi, type Deal } from "../api";
import { ResourceTablePage } from "../components/ResourceTablePage";

const tone = (s: string) =>
  s === "won" ? "success" : s === "lost" ? "danger" : "info";

/** Read-mostly deal list; deals are created and moved on the pipeline board. */
export function DealsPage() {
  const { t } = useTranslation();
  return (
    <ResourceTablePage<Deal>
      name="deals"
      api={dealsApi}
      entityType="deal"
      csv="deals"
      canCreate={false}
      fields={[{ key: "title", labelKey: "crm.field.title", required: true }]}
      columns={[
        {
          key: "title",
          title: t("crm.field.title"),
          sortable: true,
          getValue: (r) => r.title,
          render: (r) => <strong>{r.title}</strong>,
        },
        {
          key: "amountMinor",
          title: t("crm.field.amount"),
          align: "right",
          getValue: (r) => r.amountMinor,
          render: (r) => (
            <MoneyDisplay minorUnits={r.amountMinor} currency={r.currency} />
          ),
        },
        {
          key: "status",
          title: t("crm.field.status"),
          sortable: true,
          getValue: (r) => r.status,
          render: (r) => (
            <StatusPill
              label={t(`crm.dealStatus.${r.status}`)}
              tone={tone(r.status)}
              dot={false}
            />
          ),
        },
      ]}
    />
  );
}

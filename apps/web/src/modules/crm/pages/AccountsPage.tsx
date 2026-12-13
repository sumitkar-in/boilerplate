import { useTranslation } from "react-i18next";
import { accountsApi, type Account } from "../api";
import type { FieldSpec } from "../components/ResourceFormModal";
import { ResourceTablePage } from "../components/ResourceTablePage";

const fields: FieldSpec[] = [
  { key: "name", labelKey: "crm.field.name", required: true },
  { key: "industry", labelKey: "crm.field.industry" },
  { key: "website", labelKey: "crm.field.website" },
  { key: "email", labelKey: "crm.field.email", type: "email" },
  { key: "phone", labelKey: "crm.field.phone", type: "tel" },
  { key: "notes", labelKey: "crm.field.notes", type: "textarea" },
];

export function AccountsPage() {
  const { t } = useTranslation();
  return (
    <ResourceTablePage<Account>
      name="accounts"
      api={accountsApi}
      entityType="account"
      csv="accounts"
      fields={fields}
      columns={[
        {
          key: "name",
          title: t("crm.field.name"),
          sortable: true,
          getValue: (r) => r.name,
          render: (r) => <strong>{r.name}</strong>,
        },
        {
          key: "industry",
          title: t("crm.field.industry"),
          sortable: true,
          getValue: (r) => r.industry ?? "",
        },
        {
          key: "email",
          title: t("crm.field.email"),
          sortable: true,
          getValue: (r) => r.email ?? "",
        },
        {
          key: "phone",
          title: t("crm.field.phone"),
          getValue: (r) => r.phone ?? "",
        },
      ]}
    />
  );
}

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { accountsApi, contactsApi, type Account, type Contact } from "../api";
import type { FieldSpec } from "../components/ResourceFormModal";
import { ResourceTablePage } from "../components/ResourceTablePage";

export function ContactsPage() {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => {
    // Dropdown source, not a table: one generous server page.
    void accountsApi
      .list({ limit: 500, sortBy: "name", sortDir: "asc" })
      .then((r) => setAccounts(r.rows))
      .catch(() => setAccounts([]));
  }, []);

  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const fields: FieldSpec[] = [
    { key: "name", labelKey: "crm.field.name", required: true },
    { key: "title", labelKey: "crm.field.jobTitle" },
    { key: "email", labelKey: "crm.field.email", type: "email" },
    { key: "phone", labelKey: "crm.field.phone", type: "tel" },
    {
      key: "accountId",
      labelKey: "crm.field.account",
      type: "select",
      options: [
        { value: "", label: t("crm.none") },
        ...accounts.map((a) => ({ value: a.id, label: a.name })),
      ],
    },
  ];

  return (
    <ResourceTablePage<Contact>
      name="contacts"
      api={contactsApi}
      entityType="contact"
      csv="contacts"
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
          key: "title",
          title: t("crm.field.jobTitle"),
          getValue: (r) => r.title ?? "",
        },
        {
          key: "email",
          title: t("crm.field.email"),
          sortable: true,
          getValue: (r) => r.email ?? "",
        },
        {
          key: "accountId",
          title: t("crm.field.account"),
          getValue: (r) => (r.accountId ? (names.get(r.accountId) ?? "") : ""),
        },
      ]}
    />
  );
}

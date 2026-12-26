import { useTranslation } from "react-i18next";
import { Select, useAsyncData } from "@boilerplate/ui-common";
import { salespeople } from "../../api/billing";

/** Who made the sale, for commission. Draws nothing while there are no employees. */
export function SalespersonSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { data } = useAsyncData(salespeople, t("retail.failed"));
  if (!data?.length) return null;
  return (
    <Select
      label={t("retail.billing.salesperson")}
      value={value}
      options={[
        { value: "", label: t("retail.billing.noSalesperson") },
        ...data.map((p) => ({ value: p.id, label: p.name })),
      ]}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

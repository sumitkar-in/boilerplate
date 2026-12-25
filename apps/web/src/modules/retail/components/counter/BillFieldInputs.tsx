import { useTranslation } from "react-i18next";
import { Input, Select, useAsyncData } from "@boilerplate/ui-common";
import { listBillFields } from "../../api/retail";

type Props = {
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
};

/** The tenant's own questions for this bill. */
export function BillFieldInputs({ values, onChange }: Props) {
  const { t } = useTranslation();
  const { data } = useAsyncData(listBillFields, t("retail.failed"));
  return (
    <>
      {data
        ?.filter((f) => f.isActive)
        .map((f) => {
          const set = (v: string) => onChange({ ...values, [f.id]: v });
          return f.type === "select" ? (
            <Select
              key={f.id}
              label={f.label}
              value={values[f.id] ?? ""}
              options={[
                { value: "", label: t("retail.choose") },
                ...f.options.map((o) => ({ value: o, label: o })),
              ]}
              onChange={(e) => set(e.target.value)}
            />
          ) : (
            <Input
              key={f.id}
              label={f.label}
              type={f.type}
              maxLength={200}
              value={values[f.id] ?? ""}
              onChange={(e) => set(e.target.value)}
            />
          );
        })}
    </>
  );
}

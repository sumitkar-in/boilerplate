import { useTranslation } from "react-i18next";
import { Input } from "@boilerplate/ui-common";
import type { useDocumentForm } from "./useDocumentForm";

type Props = { form: ReturnType<typeof useDocumentForm> };

const FIELDS = ["hsnCode", "unitCode", "quantity"] as const;

/** HSN/SAC, unit and quantity per item, needed by GST returns and e-invoices. */
export function ItemGstFields({ form: f }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      {f.items.map((item, index) => (
        <div key={item.key} className="grid grid-cols-3 gap-3">
          {FIELDS.map((field) => (
            <Input
              key={field}
              label={t(`accounting.documents.${field}`, { n: index + 1 })}
              value={item[field] ?? ""}
              onChange={(e) =>
                f.setItems(
                  f.items.map((i) =>
                    i.key === item.key ? { ...i, [field]: e.target.value } : i,
                  ),
                )
              }
            />
          ))}
        </div>
      ))}
    </div>
  );
}

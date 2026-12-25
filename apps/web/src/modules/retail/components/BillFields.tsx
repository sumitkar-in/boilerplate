import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Select,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  addBillField,
  listBillFields,
  setBillField,
  type BillField,
} from "../api/retail";

const TYPES: BillField["type"][] = ["text", "number", "date", "select"];

/** Define the extra questions asked at billing. */
export function BillFields() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [version, setVersion] = useState(0);
  const load = useCallback(() => {
    void version;
    return listBillFields();
  }, [version]);
  const { data } = useAsyncData(load, t("retail.failed"));
  const [label, setLabel] = useState("");
  const [type, setType] = useState<BillField["type"]>("text");
  const [choices, setChoices] = useState("");
  const run = (action: Promise<unknown>) =>
    action
      .then(() => {
        setVersion((v) => v + 1);
        setLabel("");
        setChoices("");
      })
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("retail.failed"), "error"),
      );
  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-base font-semibold">
        {t("retail.billFields.title")}
      </h2>
      {data?.map((f) => (
        <Switch
          key={f.id}
          checked={f.isActive}
          label={`${f.label} (${t(`retail.billFields.types.${f.type}`)})`}
          onChange={(on) => void run(setBillField(f.id, on))}
        />
      ))}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Input
          label={t("retail.billFields.label")}
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Select
          label={t("retail.billFields.type")}
          value={type}
          options={TYPES.map((v) => ({
            value: v,
            label: t(`retail.billFields.types.${v}`),
          }))}
          onChange={(e) => setType(e.target.value as BillField["type"])}
        />
        {type === "select" && (
          <Input
            label={t("retail.billFields.choices")}
            value={choices}
            onChange={(e) => setChoices(e.target.value)}
          />
        )}
      </div>
      <Button
        className="mt-3"
        disabled={!label.trim()}
        onClick={() =>
          void run(
            addBillField({
              label,
              type,
              ...(type === "select" ? { options: choices.split(",") } : {}),
            }),
          )
        }
      >
        {t("retail.billFields.add")}
      </Button>
    </section>
  );
}

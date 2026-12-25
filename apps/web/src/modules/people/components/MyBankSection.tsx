import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { HR_BANK_KINDS } from "@boilerplate/contracts";
import { myBank, saveMyBank } from "../api/me";

export function MyBankSection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data, reload } = useAsyncData(myBank, t("people.loadFailed"));
  const [kind, setKind] = useState<string>(HR_BANK_KINDS[0]);
  const [value, setValue] = useState("");
  if (!data) return null;
  const label = (k: string) => t(`people.identifierKinds.${k}`);

  async function save() {
    try {
      const result = await saveMyBank({ kind, value: value.trim() });
      showToast(
        t(result.pending ? "ess.bank.sent" : "ess.bank.unchanged"),
        "success",
      );
      setValue("");
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    }
  }

  return (
    <div className="mb-4">
      <h3>{t("ess.bank.title")}</h3>
      {data.stored.map((row) => (
        <p key={row.kind}>
          <strong>{label(row.kind)}: </strong>
          {row.value}
        </p>
      ))}
      {data.pending.map((row) => (
        <p key={row.kind}>
          {t("ess.bank.waiting", { field: label(row.kind), value: row.to })}
        </p>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label={t("ess.bank.field")}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          options={HR_BANK_KINDS.map((k) => ({ value: k, label: label(k) }))}
        />
        <Input
          label={t("ess.bank.value")}
          autoComplete="off"
          maxLength={64}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button disabled={!value.trim()} onClick={() => void save()}>
          {t("ess.bank.request")}
        </Button>
      </div>
    </div>
  );
}

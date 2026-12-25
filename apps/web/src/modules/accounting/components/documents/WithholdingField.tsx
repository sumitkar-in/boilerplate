import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Select, useAsyncData } from "@boilerplate/ui-common";
import { listWithholdingSections } from "../../api/withholding";

type Props = {
  kind: "tds" | "tcs";
  value: string;
  onChange: (code: string) => void;
};

/** The income-tax section, when tax is deducted or collected on this document. Hidden until sections exist. */
export function WithholdingField({ kind, value, onChange }: Props) {
  const { t } = useTranslation();
  const load = useCallback(() => listWithholdingSections(), []);
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  // One code can have several dated rows; the server picks the one in force.
  const sections = new Map(
    (data ?? [])
      .filter((s) => s.kind === kind && s.isActive)
      .map((s) => [s.code, s.name]),
  );
  if (sections.size === 0) return null;
  return (
    <Select
      label={t(`accounting.withholding.${kind}Section`)}
      value={value}
      options={[
        { value: "", label: t("accounting.withholding.none") },
        ...[...sections].map(([code, name]) => ({ value: code, label: name })),
      ]}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

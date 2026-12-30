import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Select, useAsyncData } from "@boilerplate/ui-common";
import {
  lastWithholdingSection,
  listWithholdingSections,
} from "../../api/withholding";

type Props = {
  kind: "tds" | "tcs";
  partyId: string;
  value: string;
  onChange: (code: string) => void;
};

/**
 * The income-tax section, when tax is deducted or collected on this document. Hidden until sections exist.
 * Choosing a party brings back the section last used for it, so tax is not missed by oversight.
 */
export function WithholdingField({ kind, partyId, value, onChange }: Props) {
  const { t } = useTranslation();
  const load = useCallback(() => listWithholdingSections(), []);
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  // One code can have several dated rows; the server picks the one in force.
  const sections = new Map(
    (data ?? [])
      .filter((s) => s.kind === kind && s.isActive)
      .map((s) => [s.code, s.name]),
  );
  const hasSections = sections.size > 0;
  // What was suggested, so a section picked by hand is never replaced.
  const [suggested, setSuggested] = useState("");
  useEffect(() => {
    if (!hasSections || !partyId || value !== suggested) return;
    let live = true;
    lastWithholdingSection(partyId, kind)
      .then(({ sectionCode }) => {
        if (!live) return;
        setSuggested(sectionCode ?? "");
        onChange(sectionCode ?? "");
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // Only a change of party asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partyId, hasSections, kind]);
  if (!hasSections) return null;
  return (
    <Select
      label={t(`accounting.withholding.${kind}Section`)}
      helperText={
        value && value === suggested
          ? t("accounting.withholding.suggested")
          : undefined
      }
      value={value}
      options={[
        { value: "", label: t("accounting.withholding.none") },
        ...[...sections].map(([code, name]) => ({ value: code, label: name })),
      ]}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

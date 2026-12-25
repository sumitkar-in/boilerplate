import { useTranslation } from "react-i18next";
import { AdvancedDataTable } from "@boilerplate/ui-common";
import type { HrIdentifier } from "../api/people";
import { col } from "./col";

/** Identifiers as the server masks them. */
export function IdentifiersTable({
  identifiers,
}: {
  identifiers: HrIdentifier[];
}) {
  const { t } = useTranslation();
  return (
    <>
      <h3>{t("people.identifiers.title")}</h3>
      <AdvancedDataTable<HrIdentifier>
        data={identifiers}
        rowKey={(r) => r.kind}
        emptyMessage={t("people.identifiers.empty")}
        columns={[
          col("kind", t("people.identifiers.kind"), (r: HrIdentifier) =>
            t(`people.identifierKinds.${r.kind}`),
          ),
          col(
            "value",
            t("people.identifiers.value"),
            (r: HrIdentifier) => r.value,
          ),
        ]}
      />
    </>
  );
}

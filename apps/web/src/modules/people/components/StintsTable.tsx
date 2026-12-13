import { useTranslation } from "react-i18next";
import { AdvancedDataTable } from "@boilerplate/ui-common";
import type { HrStint } from "../api/people";
import { col } from "./col";

/** Every period of employment, oldest first: an employee can join, leave and come back more than once. */
export function StintsTable({ stints }: { stints: HrStint[] }) {
  const { t } = useTranslation();
  return (
    <>
      <h3>{t("people.stints.title")}</h3>
      <AdvancedDataTable<HrStint>
        data={stints}
        rowKey={(r) => r.id}
        emptyMessage={t("people.stints.empty")}
        columns={[
          col("joined", t("people.stints.joined"), (r: HrStint) => r.joinedOn),
          col(
            "left",
            t("people.stints.left"),
            (r: HrStint) => r.leftOn ?? t("people.stints.current"),
          ),
          col(
            "reason",
            t("people.history.reason"),
            (r: HrStint) => r.leaveReason ?? "",
          ),
        ]}
      />
    </>
  );
}

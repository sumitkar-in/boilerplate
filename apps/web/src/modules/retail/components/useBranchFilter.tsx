import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Select, type AdvancedTableColumn } from "@boilerplate/ui-common";
import { useBranches } from "../../accounting";
import { textColumn } from "./billColumns";

/**
 * The branch column and filter of a document list. Nothing shows while there is no branch, so a single shop's
 * lists look as before.
 */
export function useBranchFilter<T extends { branchId?: string | null }>() {
  const { t } = useTranslation();
  const { branches } = useBranches(false);
  const [branchId, setBranchId] = useState("");

  const columns = useMemo<AdvancedTableColumn<T>[]>(
    () =>
      branches.length
        ? [
            textColumn<T>(
              "branch",
              t("retail.lists.branch"),
              (r) => branches.find((b) => b.id === r.branchId)?.name ?? "",
            ),
          ]
        : [],
    [branches, t],
  );
  const filter = useCallback(
    () =>
      branches.length ? (
        <Select
          aria-label={t("retail.lists.branch")}
          value={branchId}
          options={[
            { value: "", label: t("retail.analytics.allBranches") },
            ...branches.map((b) => ({ value: b.id, label: b.name })),
          ]}
          onChange={(e) => setBranchId(e.target.value)}
        />
      ) : null,
    [branches, branchId, t],
  );
  return { branchId, columns, filter };
}

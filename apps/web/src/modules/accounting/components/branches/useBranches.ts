import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import {
  getMyBranchAccess,
  listBranches,
  type BranchAccess,
} from "../../api/branches";

/**
 * The branches the user may use: the tenant's active ones for a picker, or all of them to show the code of an old
 * voucher's branch. A user limited to some branches (ADR 0092) gets only those, and `restricted` is true, so a
 * picker has no "no branch" choice for them.
 */
export function useBranches(activeOnly = true) {
  const { t } = useTranslation();
  const load = useCallback(
    async () => ({
      all: await listBranches(activeOnly),
      // The server enforces the limit; if this lookup fails the pickers still work, unrestricted.
      access: await getMyBranchAccess().catch((): BranchAccess => ({
        restricted: false,
        branchIds: [],
      })),
    }),
    [activeOnly],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const restricted = data?.access.restricted ?? false;
  const branches = useMemo(
    () =>
      (data?.all ?? []).filter(
        (b) => !restricted || data?.access.branchIds.includes(b.id),
      ),
    [data, restricted],
  );
  const byId = useMemo(
    () => new Map(branches.map((b) => [b.id, b])),
    [branches],
  );
  return { branches, byId, restricted, loaded: data !== undefined };
}

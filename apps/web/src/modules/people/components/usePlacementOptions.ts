import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { activeMasters, allEmployees } from "../api/people";
import { namedList, type Named } from "../api/lifecycle";

export const PLACEMENT_KEYS = [
  "departmentId",
  "branchId",
  "designationId",
  "gradeId",
  "jobRoleId",
  "businessUnitId",
  "costCentreId",
  "managerId",
] as const;
export type PlacementKey = (typeof PLACEMENT_KEYS)[number];
export type PlacementOptions = Record<PlacementKey, Named[]>;

/** The choices behind each placement field. A list the caller may not read is simply empty. */
export function usePlacementOptions(): PlacementOptions | null {
  const { t } = useTranslation();
  const load = useCallback(async () => {
    const or = (list: Promise<Named[]>) => list.catch(() => [] as Named[]);
    const [
      departmentId,
      branchId,
      designationId,
      gradeId,
      jobRoleId,
      businessUnitId,
      costCentreId,
      managerId,
    ] = await Promise.all([
      or(namedList("/departments")),
      or(namedList("/org/branches")),
      or(activeMasters("designations")),
      or(activeMasters("grades")),
      or(activeMasters("job-roles")),
      or(activeMasters("business-units")),
      or(namedList("/accounting/cost-centres")),
      or(allEmployees()),
    ]);
    return {
      departmentId,
      branchId,
      designationId,
      gradeId,
      jobRoleId,
      businessUnitId,
      costCentreId,
      managerId,
    };
  }, []);
  return useAsyncData(load, t("people.loadFailed")).data ?? null;
}

import type { TFunction } from "i18next";
import { recalculate } from "../api/payroll";

/**
 * Pay dated in an earlier month may change months already approved. Prepares the first correction and returns
 * what to tell the user, or nothing when no approved month is affected.
 */
export async function correctPastMonths(
  from: string,
  employeeId: string,
  t: TFunction,
): Promise<string | null> {
  if (from.slice(0, 7) >= new Date().toISOString().slice(0, 7)) return null;
  try {
    const next = await recalculate(from, [employeeId]);
    return t("payroll.pay.corrected", { month: next.month });
  } catch (e) {
    // Nothing to correct, or a run that cannot be corrected yet: the pay itself is already saved.
    return e instanceof Error ? e.message : null;
  }
}

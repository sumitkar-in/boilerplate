import type { TFunction } from "i18next";
import { recalculate } from "../api/payroll";
import { localDay } from "@boilerplate/ui-common";

export type CorrectionNote = { text: string; type: "success" | "error" };

/**
 * Prepares a draft correction for the first approved month from `from` that differs, and returns what to tell the
 * user: nothing when no month does.
 */
export async function correctPastMonths(
  from: string,
  employeeIds: string[],
  t: TFunction,
): Promise<CorrectionNote | null> {
  if (from.slice(0, 7) >= localDay().slice(0, 7)) return null;
  try {
    const next = await recalculate(from, employeeIds);
    return {
      text: t("payroll.pay.corrected", { month: next.month }),
      type: "success",
    };
  } catch (e) {
    if (!(e instanceof Error) || e.message.startsWith("Nothing to correct"))
      return null;
    return { text: e.message, type: "error" };
  }
}

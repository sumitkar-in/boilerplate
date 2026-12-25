import { registerAs } from '@nestjs/config';

const int = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** How demand is estimated and what counts as unusual. Defaults are declared here, once. */
export const insightsConfig = registerAs('insights', () => ({
  /** Weeks of sales a forecast looks back over; recent weeks weigh more. */
  historyWeeks: int('INSIGHTS_HISTORY_WEEKS', 8),
  /** Days a reorder has to last. */
  coverDays: int('INSIGHTS_COVER_DAYS', 30),
  /** Days a supplier takes to deliver. */
  leadDays: int('INSIGHTS_LEAD_DAYS', 7),
  /** A bill discount above this share of the bill, in percent. */
  discountPercent: int('INSIGHTS_DISCOUNT_PERCENT', 30),
  /** A bill this many times the usual (median) one. */
  largeBillTimes: int('INSIGHTS_LARGE_BILL_TIMES', 10),
  /** Fewer bills than this say nothing about what is usual. */
  minBills: int('INSIGHTS_MIN_BILLS', 20),
  /** Returns above this share of one cashier's sales, in percent. */
  returnPercent: int('INSIGHTS_RETURN_PERCENT', 20),
}));

export type InsightsConfig = ReturnType<typeof insightsConfig>;

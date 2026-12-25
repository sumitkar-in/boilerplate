import { registerAs } from '@nestjs/config';

const int = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** Limits of the on-screen and exported reports. Defaults are declared here, once. */
export const reportConfig = registerAs('report', () => ({
  /** The longest date range one report covers. */
  /** How many best sellers the home page lists. */
  topProducts: int('REPORT_TOP_PRODUCTS', 5),
  maxDays: int('REPORT_MAX_DAYS', 366),
  /** How many things one custom report may group by at once. */
  maxGroups: int('REPORT_MAX_GROUPS', 3),
  /** More than any tenant keeps; branch names are read in one page. */
  branchLimit: int('REPORT_BRANCH_LIMIT', 500),
}));

export type ReportConfig = ReturnType<typeof reportConfig>;

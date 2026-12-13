/** Rates are stored as integer basis points (1 percent = 100). These convert text without floating point. */

const PERCENT = /^\d{1,3}(\.\d{1,2})?$/;

/** "18" gives 1800, "9.5" gives 950. Null when the text is not a percentage with up to two decimals. */
export function percentToBp(text: string): number | null {
  const t = text.trim();
  if (!PERCENT.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** 1800 gives "18", 950 gives "9.5". */
export function bpToPercent(bp: number): string {
  const whole = Math.trunc(bp / 100);
  const frac = String(bp % 100)
    .padStart(2, "0")
    .replace(/0$/, "");
  return frac === "" || frac === "0" ? String(whole) : `${whole}.${frac}`;
}

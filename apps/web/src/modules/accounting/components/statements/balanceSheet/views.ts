/** The ways the balance sheet can be laid out. All of them read the same report. */
export const BALANCE_SHEET_VIEWS = [
  "vertical",
  "report",
  "horizontal",
  "condensed",
  "comparative",
] as const;
export type BalanceSheetView = (typeof BALANCE_SHEET_VIEWS)[number];

const STORAGE_KEY = "accounting.balanceSheet.view";

export function loadView(): BalanceSheetView {
  const saved = localStorage.getItem(STORAGE_KEY);
  return BALANCE_SHEET_VIEWS.find((v) => v === saved) ?? "vertical";
}

export function saveView(view: BalanceSheetView) {
  localStorage.setItem(STORAGE_KEY, view);
}

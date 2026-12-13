import { MoneyDisplay } from "@boilerplate/ui-common";
import type { Bal } from "../api";

/** A balance with its Dr/Cr side; nil shows as 0 with no side. */
export function BalanceCell({ bal, currency }: { bal: Bal; currency: string }) {
  return (
    <MoneyDisplay
      minorUnits={bal.minor}
      currency={currency}
      side={bal.side === "Dr" ? "dr" : bal.side === "Cr" ? "cr" : undefined}
    />
  );
}

import { useTranslation } from "react-i18next";
import { Merge, Wallet } from "lucide-react";
import { Button, type ChartAccountRow } from "@boilerplate/ui-common";

type Props = {
  row: ChartAccountRow;
  onPick: (kind: "opening" | "merge", ledgerId: string) => void;
};

/** Opening balance and merge, for a ledger the business added itself. */
export function LedgerRowActions({ row, onPick }: Props) {
  const { t } = useTranslation();
  if (row.isSystem || row.inactive) return null;
  return (
    <>
      {(["opening", "merge"] as const).map((kind) => {
        const Icon = kind === "opening" ? Wallet : Merge;
        const label = t(`accounting.ledgerActions.${kind}`, { name: row.name });
        return (
          <Button
            key={kind}
            variant="ghost"
            size="sm"
            aria-label={label}
            title={label}
            onClick={(e) => {
              e.stopPropagation();
              onPick(kind, row.id);
            }}
          >
            <Icon size={13} aria-hidden="true" />
          </Button>
        );
      })}
    </>
  );
}

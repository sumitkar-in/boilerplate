import { useState, type ReactNode } from "react";
import type { Party } from "../../api/receivables";
import { PartyCreditDialog } from "./PartyCreditDialog";
import { PartyDetailsDialog } from "./PartyDetailsDialog";
import { PartyOpeningDialog } from "./PartyOpeningDialog";

type Kind = "details" | "credit" | "opening";

const dialogByKind = {
  details: PartyDetailsDialog,
  credit: PartyCreditDialog,
  opening: PartyOpeningDialog,
};

/** The row actions that open a dialog on the Parties tab (details, credit terms, opening balance) and the open dialog. */
export function usePartyDialogs(canWrite: boolean): {
  handlers: {
    onDetails: (p: Party) => void;
    onCredit: (p: Party) => void;
    onOpening?: (p: Party) => void;
  };
  dialogs: ReactNode;
} {
  const [open, setOpen] = useState<{ kind: Kind; party: Party } | null>(null);
  const show = (kind: Kind) => (party: Party) => setOpen({ kind, party });
  const Dialog = open ? dialogByKind[open.kind] : null;
  return {
    handlers: {
      onDetails: show("details"),
      onCredit: show("credit"),
      onOpening: canWrite ? show("opening") : undefined,
    },
    dialogs:
      open && Dialog ? (
        <Dialog
          key={`${open.kind}-${open.party.id}`}
          party={open.party}
          canWrite={canWrite}
          onClose={() => setOpen(null)}
        />
      ) : null,
  };
}

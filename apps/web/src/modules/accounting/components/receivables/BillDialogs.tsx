import type { Bill } from "../../api/receivables";
import { AllocateDialog } from "./AllocateDialog";
import { BillViewDialog } from "./BillViewDialog";
import { SettleDialog } from "./SettleDialog";
import { WriteOffDialog } from "./WriteOffDialog";

type Props = {
  viewing: Bill | null;
  allocating: Bill | null;
  canUndo: boolean;
  onChanged: () => void;
  onCloseView: () => void;
  onCloseAllocate: () => void;
  settling: Bill | null;
  onCloseSettle: () => void;
  writingOff: Bill | null;
  onCloseWriteOff: () => void;
};

/** The two dialogs a bill row can open: its view (with applied amounts and Undo) and the allocate form. */
export function BillDialogs({
  viewing,
  allocating,
  canUndo,
  onChanged,
  onCloseView,
  onCloseAllocate,
  settling,
  onCloseSettle,
  writingOff,
  onCloseWriteOff,
}: Props) {
  return (
    <>
      {viewing && (
        <BillViewDialog
          bill={viewing}
          canUndo={canUndo}
          onChanged={onChanged}
          onClose={onCloseView}
        />
      )}
      {allocating && (
        <AllocateDialog
          key={allocating.id}
          bill={allocating}
          onClose={onCloseAllocate}
          onDone={onChanged}
        />
      )}
      {settling && (
        <SettleDialog
          key={settling.id}
          bill={settling}
          onClose={onCloseSettle}
          onDone={onChanged}
        />
      )}
      {writingOff && (
        <WriteOffDialog
          key={writingOff.id}
          bill={writingOff}
          onClose={onCloseWriteOff}
          onDone={onChanged}
        />
      )}
    </>
  );
}

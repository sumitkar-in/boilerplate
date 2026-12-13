import type { Bill } from "../../api/receivables";
import { AllocateDialog } from "./AllocateDialog";
import { BillViewDialog } from "./BillViewDialog";

type Props = {
  viewing: Bill | null;
  allocating: Bill | null;
  canUndo: boolean;
  onChanged: () => void;
  onCloseView: () => void;
  onCloseAllocate: () => void;
};

/** The two dialogs a bill row can open: its view (with applied amounts and Undo) and the allocate form. */
export function BillDialogs({
  viewing,
  allocating,
  canUndo,
  onChanged,
  onCloseView,
  onCloseAllocate,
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
    </>
  );
}

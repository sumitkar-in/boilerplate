import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FileMinus } from "lucide-react";
import type { RegisterSide } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { NoteDialog } from "./NoteDialog";

type Props = {
  voucherId: string;
  number: string;
  side: RegisterSide;
  onDone: () => void;
};

export function NoteButton({ voucherId, number, side, onDone }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = t(`accounting.registers.note.new.${side}`, { number });
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
      >
        <FileMinus size={14} aria-hidden="true" />
      </Button>
      {open && (
        <NoteDialog
          voucherId={voucherId}
          title={label}
          onClose={() => setOpen(false)}
          onDone={onDone}
        />
      )}
    </>
  );
}

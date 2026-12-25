import { Ban, LogIn, LogOut, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, RowActions } from "@boilerplate/ui-common";
import type { VisitAction, Visitor } from "../api";

type Props = {
  visitor: Visitor;
  onMove: (visitor: Visitor, action: VisitAction) => void;
  onEdit: (visitor: Visitor) => void;
  onDelete: (visitor: Visitor) => void;
};

export function VisitorRowActions({
  visitor,
  onMove,
  onEdit,
  onDelete,
}: Props) {
  const { t } = useTranslation();
  // Icons with names: text buttons do not fit the cell and get clipped.
  const move = (action: VisitAction, label: string, Icon: LucideIcon) => (
    <Button
      variant="ghost"
      size="sm"
      aria-label={t(`visitors.${label}`)}
      title={t(`visitors.${label}`)}
      onClick={() => onMove(visitor, action)}
    >
      <Icon size={16} aria-hidden />
    </Button>
  );
  const open =
    visitor.status === "expected" || visitor.status === "checked_in";

  return (
    <div className="flex items-center justify-end gap-1">
      {visitor.status === "expected" && move("check-in", "checkIn", LogIn)}
      {visitor.status === "expected" && move("cancel", "cancelVisit", Ban)}
      {visitor.status === "checked_in" && move("check-out", "checkOut", LogOut)}
      <RowActions
        editLabel={t("visitors.edit")}
        deleteLabel={t("visitors.delete")}
        onEdit={open ? () => onEdit(visitor) : undefined}
        onDelete={() => onDelete(visitor)}
      />
    </div>
  );
}

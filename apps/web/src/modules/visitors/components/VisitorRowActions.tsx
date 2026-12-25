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
  const move = (action: VisitAction, label: string) => (
    <Button variant="ghost" size="sm" onClick={() => onMove(visitor, action)}>
      {t(`visitors.${label}`)}
    </Button>
  );
  const open =
    visitor.status === "expected" || visitor.status === "checked_in";

  return (
    <div className="flex items-center justify-end gap-1">
      {visitor.status === "expected" && move("check-in", "checkIn")}
      {visitor.status === "expected" && move("cancel", "cancelVisit")}
      {visitor.status === "checked_in" && move("check-out", "checkOut")}
      <RowActions
        editLabel={t("visitors.edit")}
        deleteLabel={t("visitors.delete")}
        onEdit={open ? () => onEdit(visitor) : undefined}
        onDelete={() => onDelete(visitor)}
      />
    </div>
  );
}

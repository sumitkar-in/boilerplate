import { useTranslation } from "react-i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import { moveVisit, type VisitAction, type Visitor } from "../api";
import { useVisitorColumns } from "./useVisitorColumns";
import { VisitorRowActions } from "./VisitorRowActions";

const MOVED: Record<VisitAction, string> = {
  "check-in": "visitors.checkedIn",
  "check-out": "visitors.checkedOut",
  cancel: "visitors.visitCancelled",
};

type Args = {
  run: (work: () => Promise<unknown>, done: string) => Promise<boolean>;
  onEdit: (visitor: Visitor) => void;
  onDelete: (visitor: Visitor) => void;
};

/** The data columns plus each row's visit actions. */
export function useVisitorTable({
  run,
  onEdit,
  onDelete,
}: Args): AdvancedTableColumn<Visitor>[] {
  const { t } = useTranslation();
  return [
    ...useVisitorColumns(),
    {
      key: "actions",
      title: "",
      align: "right",
      // Wide enough for two visit actions beside edit and delete.
      width: "13rem",
      isAction: true,
      filterable: false,
      sortable: false,
      getValue: () => "",
      render: (row) => (
        <VisitorRowActions
          visitor={row}
          onMove={(v, action) =>
            void run(() => moveVisit(v.id, action), t(MOVED[action]))
          }
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ),
    },
  ];
}

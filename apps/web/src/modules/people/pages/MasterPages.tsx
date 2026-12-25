import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  Button,
  useAccess,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { listMasters, type HrMaster, type HrMasterKind } from "../api/people";
import { col } from "../components/col";
import { ListPage } from "../components/ListPage";
import { MasterFormModal } from "../components/MasterFormModal";

type Editing = { row: HrMaster | null; reload: () => Promise<unknown> };

function MasterPage({ kind }: { kind: HrMasterKind }) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [editing, setEditing] = useState<Editing | null>(null);
  const load = useCallback(
    (q: ServerTableQuery) => listMasters(kind, q),
    [kind],
  );
  const columns = useMemo(
    () => [
      col("name", t("people.masters.name"), (r: HrMaster) => r.name),
      ...(kind === "grades"
        ? [
            col("level", t("people.masters.level"), (r: HrMaster) =>
              String(r.level),
            ),
          ]
        : []),
      col("status", t("people.masters.status"), (r: HrMaster) =>
        t(`people.masters.${r.isActive ? "active" : "retired"}`),
      ),
    ],
    [kind, t],
  );
  return (
    <>
      <ListPage<HrMaster>
        i18n={`people.${kind}`}
        load={load}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canConfigure && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setEditing({ row: null, reload })}
            >
              <Plus size={14} aria-hidden="true" />
              {t("people.masters.add")}
            </Button>
          )
        }
        actions={
          canConfigure
            ? (row, reload) => (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditing({ row, reload })}
                >
                  {t("people.masters.edit")}
                </Button>
              )
            : undefined
        }
      />
      {editing && (
        <MasterFormModal
          kind={kind}
          row={editing.row}
          onClose={() => setEditing(null)}
          onDone={() => void editing.reload()}
        />
      )}
    </>
  );
}

export const DesignationsPage = () => (
  <MasterPage key="designations" kind="designations" />
);
export const GradesPage = () => <MasterPage key="grades" kind="grades" />;
export const JobRolesPage = () => (
  <MasterPage key="job-roles" kind="job-roles" />
);
export const BusinessUnitsPage = () => (
  <MasterPage key="business-units" kind="business-units" />
);

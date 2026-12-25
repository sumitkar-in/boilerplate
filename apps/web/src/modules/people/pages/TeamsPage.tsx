import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  Button,
  useAccess,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { listTeams, type HrTeam } from "../api/organisation";
import { col } from "../components/col";
import { ListPage } from "../components/ListPage";
import { TeamFormModal } from "../components/TeamFormModal";
import { TeamMembersModal } from "../components/TeamMembersModal";

type Editing = { row: HrTeam | null; reload: () => Promise<unknown> };

export function TeamsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [members, setMembers] = useState<HrTeam | null>(null);
  const load = useCallback((q: ServerTableQuery) => listTeams(q), []);
  const columns = useMemo(
    () => [
      col("name", t("people.masters.name"), (r: HrTeam) => r.name),
      col("lead", t("people.org.lead"), (r: HrTeam) => r.leadName ?? ""),
      col("status", t("people.masters.status"), (r: HrTeam) =>
        t(`people.masters.${r.isActive ? "active" : "retired"}`),
      ),
    ],
    [t],
  );
  return (
    <>
      <ListPage<HrTeam>
        i18n="people.teams"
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
        actions={(row, reload) => (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setMembers(row)}>
              {t("people.org.members")}
            </Button>
            {canConfigure && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditing({ row, reload })}
              >
                {t("people.masters.edit")}
              </Button>
            )}
          </div>
        )}
      />
      {editing && (
        <TeamFormModal
          row={editing.row}
          onClose={() => setEditing(null)}
          onDone={() => void editing.reload()}
        />
      )}
      {members && (
        <TeamMembersModal team={members} onClose={() => setMembers(null)} />
      )}
    </>
  );
}

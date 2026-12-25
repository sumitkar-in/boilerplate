import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  addTeamMember,
  endTeamMember,
  getTeamMembers,
  type HrTeam,
} from "../api/organisation";
import { TeamMemberForm } from "./TeamMemberForm";

export function TeamMembersModal({
  team,
  onClose,
}: {
  team: HrTeam;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [date, setDate] = useState("");
  const load = useCallback(() => getTeamMembers(team.id), [team.id]);
  const { data, reload } = useAsyncData(load, t("people.loadFailed"));

  async function run(work: () => Promise<unknown>) {
    try {
      await work();
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={`${team.name}`}>
      <ul className="mb-3">
        {(data ?? []).map((m) => (
          <li key={m.id} className="flex items-center gap-2">
            <span>
              {m.name} · {m.fromDate} → {m.toDate ?? ""}
            </span>
            {canConfigure && !m.toDate && (
              <Button
                size="sm"
                variant="ghost"
                disabled={!date}
                onClick={() =>
                  void run(() => endTeamMember(team.id, m.id, date))
                }
              >
                {t("people.org.endOn", { date: date || "…" })}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canConfigure && (
        <TeamMemberForm
          date={date}
          onDate={setDate}
          onAdd={(employeeId) =>
            void run(() =>
              addTeamMember(team.id, { employeeId, fromDate: date }),
            )
          }
        />
      )}
    </Modal>
  );
}

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import {
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  assignmentTargets,
  listAssignments,
  listShifts,
  removeAssignment,
} from "../api/attendance";
import { AssignForm } from "../components/AssignForm";
import { AssignmentList } from "../components/AssignmentList";
import { CaptureSettings } from "../components/CaptureSettings";
import { ShiftForm } from "../components/ShiftForm";
import { toClock } from "../minutes";

const NO_TARGETS = { employee: [], department: [], branch: [] };

export function ShiftsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [form, setForm] = useState<"shift" | "assign" | null>(null);
  const failed = t("attendance.failed");
  const shifts = useAsyncData(listShifts, failed);
  const assignments = useAsyncData(listAssignments, failed);
  const targets = useAsyncData(assignmentTargets, failed);
  const close = () => setForm(null);

  async function remove(id: string) {
    try {
      await removeAssignment(id);
      await assignments.reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <>
      {canConfigure && (
        <div className="mb-3 flex max-md:flex-wrap gap-2">
          <Button size="sm" onClick={() => setForm("shift")}>
            {t("attendance.addShift")}
          </Button>
          <Button size="sm" onClick={() => setForm("assign")}>
            {t("attendance.assign")}
          </Button>
        </div>
      )}
      {canConfigure && <CaptureSettings />}
      <h3>{t("attendance.shifts")}</h3>
      <ul>
        {shifts.data?.map((s) => (
          <li key={s.id}>
            {s.name} ·{" "}
            {s.segments
              .map((x) => `${toClock(x.start)}–${toClock(x.end)}`)
              .join(", ")}
          </li>
        ))}
      </ul>
      {canConfigure && (
        <AssignmentList
          assignments={assignments.data ?? []}
          shifts={shifts.data ?? []}
          targets={targets.data ?? NO_TARGETS}
          removeIcon={<Trash2 size={14} aria-hidden="true" />}
          onRemove={(id) => void remove(id)}
        />
      )}
      {form === "shift" && (
        <ShiftForm onClose={close} onDone={() => void shifts.reload()} />
      )}
      {form === "assign" && (
        <AssignForm
          shifts={shifts.data ?? []}
          targets={targets.data ?? NO_TARGETS}
          onClose={close}
          onDone={() => void assignments.reload()}
        />
      )}
    </>
  );
}

import { useEffect, useState } from "react";
import { conflicts, type Away, type PendingApproval } from "../api/leave";

/** Colleagues away on the dates of each waiting leave request; a warning, so a failure shows nothing. */
export function useConflicts(subject: string, rows?: PendingApproval[]) {
  const [away, setAway] = useState<Record<string, Away[]>>({});
  const ids = (rows ?? []).map((r) => r.subjectId).join(",");
  useEffect(() => {
    if (subject !== "leave.request" || !ids) return;
    conflicts(ids.split(","))
      .then(setAway)
      .catch(() => setAway({}));
  }, [subject, ids]);
  return away;
}

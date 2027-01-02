import { useEffect, useState } from "react";
import { getSchedule, type ScheduleItem } from "../api";
import { useLatest } from "./useLatest";

export function useSchedule(projectId: string, from: string, to: string) {
  const latest = useLatest();
  const [data, setData] = useState<{
    rows: ScheduleItem[];
    truncated: boolean;
  }>({ rows: [], truncated: false });
  useEffect(() => {
    void latest(() => getSchedule({ projectId, from, to }), setData);
  }, [projectId, from, to, latest]);

  return data;
}

import { useCallback, useEffect, useState } from "react";
import { getSchedule, type ScheduleItem } from "../api";
import { useAction } from "./useAction";

export function useSchedule(projectId: string, from: string, to: string) {
  const run = useAction();
  const [data, setData] = useState<{ rows: ScheduleItem[]; truncated: boolean }>(
    { rows: [], truncated: false },
  );
  const load = useCallback(async () => {
    await run(async () =>
      setData(await getSchedule({ projectId, from, to })),
    );
  }, [projectId, from, to, run]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return data;
}

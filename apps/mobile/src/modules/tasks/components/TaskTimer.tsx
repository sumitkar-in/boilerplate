import React, { useCallback, useEffect, useState } from 'react';
import { NativeButton } from '@boilerplate/ui-common/native';
import { getTimer, startTimer, stopTimer } from '../api';

/** Today in the phone's own calendar, as YYYY-MM-DD. */
const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export function TaskTimer({ taskId, run }: { taskId: string; run: (work: () => Promise<unknown>) => Promise<unknown> }) {
  const [timer, setTimer] = useState<{ taskId: string; taskKey: string } | null>(null);
  const load = useCallback(() => getTimer().then((r) => setTimer(r.timer), () => setTimer(null)), []);
  useEffect(() => {
    void load();
  }, [load]);
  const act = (work: () => Promise<unknown>) => void run(work).then(load);

  return (
    <NativeButton
      size="sm"
      label={timer ? `Stop timer${timer.taskId === taskId ? '' : ` on ${timer.taskKey}`} and log` : 'Start timer'}
      onPress={() => act(timer ? () => stopTimer(today()) : () => startTimer(taskId))}
    />
  );
}

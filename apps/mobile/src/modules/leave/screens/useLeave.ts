import { useCallback, useEffect, useState } from 'react';
import {
  applyLeave,
  cancelLeave,
  listTypes,
  myBalances,
  myRequests,
  type Application,
  type Balance,
  type LeaveRequest,
  type LeaveType,
} from '../api';

export function useLeave() {
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [error, setError] = useState('');

  const run = useCallback(async (work: () => Promise<unknown>) => {
    try {
      await work();
      setError('');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load leave');
      return false;
    }
  }, []);

  const load = useCallback(async () => {
    const [t, b, r] = await Promise.all([listTypes(), myBalances(), myRequests()]);
    setTypes(t.filter(type => type.isActive));
    setBalances(b);
    setRequests(r);
  }, []);

  useEffect(() => void run(load), [run, load]);

  return {
    types,
    balances,
    requests,
    error,
    apply: (input: Application) => run(() => applyLeave(input).then(load)),
    cancel: (id: string) => run(() => cancelLeave(id).then(load)),
  };
}

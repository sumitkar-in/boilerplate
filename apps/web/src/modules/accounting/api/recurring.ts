import type { RecurringFrequency, RecurringKind } from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "../api";

export type Recurring = {
  id: string;
  name: string;
  kind: RecurringKind;
  frequency: RecurringFrequency;
  nextDate: string | null;
  endDate: string | null;
  autoPost: boolean;
  paused: boolean;
  lastError: string | null;
};
export type RecurringRun = {
  id: string;
  dueDate: string;
  draftId: string | null;
  error: string | null;
};
export type RecurringInput = {
  draftId: string;
  name: string;
  frequency: RecurringFrequency;
  startDate: string;
  endDate?: string;
  autoPost: boolean;
};

const BASE = "/accounting/recurring";

export const listRecurring = (q: { limit: number; offset: number }) =>
  apiFetch<ListResult<Recurring>>(`${BASE}${buildQueryString(q)}`);
export const createRecurring = (body: RecurringInput) =>
  apiFetch<Recurring>(BASE, { method: "POST", body });
export const pauseRecurring = (id: string, paused: boolean) =>
  apiFetch<Recurring>(`${BASE}/${id}/${paused ? "pause" : "resume"}`, {
    method: "POST",
  });
export const recurringRuns = (id: string) =>
  apiFetch<RecurringRun[]>(`${BASE}/${id}/runs`);
export const updateRecurring = (
  id: string,
  body: {
    name: string;
    frequency: string;
    endDate: string | null;
    autoPost: boolean;
  },
) => apiFetch(`/accounting/recurring/${id}`, { method: "PATCH", body });

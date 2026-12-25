import type { VisitorStatus } from '@boilerplate/contracts';
import { apiFetch } from '../../../core/api-client';

export type Visitor = {
  id: string;
  name: string;
  phone: string;
  company: string | null;
  hostName: string | null;
  status: VisitorStatus;
  badgeNumber: string | null;
};

export type VisitorInput = {
  name: string;
  phone: string;
  company?: string;
  hostName?: string;
};

export type VisitAction = 'check-in' | 'check-out' | 'cancel';

export function listVisitors(search: string): Promise<Visitor[]> {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiFetch<{ rows: Visitor[] }>(`/visitors${query}`).then(res => res.rows);
}

/** A visitor registered from the desk app is a walk-in and is checked in at once. */
export function createVisitor(input: VisitorInput): Promise<Visitor> {
  return apiFetch<Visitor>('/visitors', { method: 'POST', body: input });
}

export function moveVisit(id: string, action: VisitAction): Promise<Visitor> {
  return apiFetch<Visitor>(`/visitors/${id}/${action}`, { method: 'POST', body: {} });
}

export function deleteVisitor(id: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/visitors/${id}`, { method: 'DELETE' });
}

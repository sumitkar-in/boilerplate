import { LEAVE_UNITS_PER_DAY, type LeaveRequestStatus } from '@boilerplate/contracts';
import { apiFetch } from '../../../core/api-client';

export type LeaveType = { id: string; name: string; isActive: boolean };
export type Balance = { leaveTypeId: string; name: string; available: number; pending: number };
export type LeaveRequest = {
  id: string;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  units: number;
  status: LeaveRequestStatus;
};
export type Application = {
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  halfDay?: boolean;
  reason?: string;
};

export const toDays = (units: number): number => units / LEAVE_UNITS_PER_DAY;

export const listTypes = () => apiFetch<LeaveType[]>('/leave/types');
export const myBalances = () => apiFetch<Balance[]>('/leave/me/balances');
export const myRequests = () =>
  apiFetch<{ rows: LeaveRequest[] }>('/leave/me/requests').then(res => res.rows);
export const applyLeave = (body: Application) =>
  apiFetch<LeaveRequest>('/leave/me/requests', { method: 'POST', body });
export const cancelLeave = (id: string) =>
  apiFetch<LeaveRequest>(`/leave/requests/${id}/cancel`, { method: 'POST', body: {} });

import { apiFetch } from '../../../core/api-client';

export type MyProfile = {
  name: string;
  email: string;
  phone: string;
  managerName: string | null;
  job: { employeeCode: string; joiningDate: string; designation: string | null; grade: string | null } | null;
};
export type MyBank = {
  stored: { kind: string; value: string }[];
  pending: { kind: string; to: string }[];
};
export type MyContact = {
  personal: { personalEmail: string | null } | null;
  addresses: { kind: string; line1: string; city: string; country: string }[];
};

export const myProfile = () => apiFetch<MyProfile>('/people/me/profile');
export const myContact = () => apiFetch<MyContact>('/people/me/personal');
export const myBank = () => apiFetch<MyBank>('/people/me/bank');
export const savePhone = (phone: string) => apiFetch('/people/me/phone', { method: 'PUT', body: { phone } });
export const saveAddress = (body: { kind: string; line1: string; city: string; country: string }) =>
  apiFetch('/people/me/address', { method: 'PUT', body });
export const requestBankChange = (kind: string, value: string) =>
  apiFetch<{ pending: boolean }>('/people/me/bank', { method: 'PUT', body: { kind, value } });

import type {
  HrAddressKind,
  HrGender,
  HrMaritalStatus,
  HrRelationship,
} from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type HrPersonal = {
  dateOfBirth: string | null;
  gender: HrGender | null;
  maritalStatus: HrMaritalStatus | null;
  personalEmail: string | null;
};
export type HrAddress = {
  kind: HrAddressKind;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  postalCode: string | null;
  country: string;
};
export type HrRelation = {
  id: string;
  name: string;
  relationship: HrRelationship;
  phone: string | null;
  isEmergencyContact: boolean;
  isDependent: boolean;
};
export type HrPersonalRecord = {
  personal: HrPersonal | null;
  addresses: HrAddress[];
  relations: HrRelation[];
};

const base = (employeeId: string) =>
  `/people/profiles/${employeeId}/personal`;

export const getPersonal = (employeeId: string) =>
  apiFetch<HrPersonalRecord>(base(employeeId));
export const savePersonal = (employeeId: string, body: object) =>
  apiFetch<HrPersonal>(base(employeeId), { method: "PUT", body });
export const saveAddress = (employeeId: string, body: object) =>
  apiFetch<HrAddress>(`${base(employeeId)}/address`, { method: "PUT", body });
export const addRelation = (employeeId: string, body: object) =>
  apiFetch<HrRelation>(`${base(employeeId)}/relations`, {
    method: "POST",
    body,
  });
export const removeRelation = (employeeId: string, id: string) =>
  apiFetch<{ ok: true }>(`${base(employeeId)}/relations/${id}`, {
    method: "DELETE",
  });

import type { HrBankKind } from "@boilerplate/contracts";
import { apiDownload, apiFetch } from "../../../core/api-client";
import type { HrDocument } from "./documents";
import type { HrPersonalRecord } from "./personal";

export type MyProfile = {
  name: string;
  email: string;
  phone: string;
  managerName: string | null;
  job: {
    employeeCode: string;
    type: string;
    joiningDate: string;
    designation: string | null;
    grade: string | null;
  } | null;
};
export type MyBank = {
  stored: { kind: HrBankKind; value: string }[];
  pending: { kind: string; from: string | null; to: string }[];
};

const base = "/people/me";

export const myProfile = () => apiFetch<MyProfile>(`${base}/profile`);
export const saveMyPhone = (body: object) =>
  apiFetch<unknown>(`${base}/phone`, { method: "PUT", body });
export const myPersonal = () => apiFetch<HrPersonalRecord>(`${base}/personal`);
export const saveMyPersonal = (body: object) =>
  apiFetch<unknown>(`${base}/personal`, { method: "PUT", body });
export const saveMyAddress = (body: object) =>
  apiFetch<unknown>(`${base}/address`, { method: "PUT", body });
export const addMyRelation = (body: object) =>
  apiFetch<unknown>(`${base}/relations`, { method: "POST", body });
export const removeMyRelation = (id: string) =>
  apiFetch<unknown>(`${base}/relations/${id}`, { method: "DELETE" });
export const myBank = () => apiFetch<MyBank>(`${base}/bank`);
export const saveMyBank = (body: object) =>
  apiFetch<{ pending: boolean }>(`${base}/bank`, { method: "PUT", body });
export const myDocuments = () => apiFetch<HrDocument[]>(`${base}/documents`);
export const uploadMyDocument = (body: FormData) =>
  apiFetch<HrDocument>(`${base}/documents`, { method: "POST", body });
export const downloadMyDocument = (id: string) =>
  apiDownload(`${base}/documents/${id}`);

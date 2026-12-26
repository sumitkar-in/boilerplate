import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type { AttendanceDeviceKind } from "@boilerplate/contracts";
import type { ServerPage } from "../../../core/components/ServerListPage";
import { apiFetch } from "../../../core/api-client";

export type Device = {
  id: string;
  serial: string;
  name: string;
  kind: AttendanceDeviceKind;
  timeZone: string;
  branchId: string | null;
  isActive: boolean;
  lastSeenAt: string | null;
};
export type Enrolment = {
  id: string;
  deviceId: string | null;
  deviceUser: string;
  employeeName: string | null;
  fromDate: string;
  consentedOn: string | null;
};
export type Waiting = {
  deviceId: string;
  deviceName: string;
  deviceUser: string;
  reads: number;
};
export type ImportStatus = {
  state: string;
  error: string | null;
  result: {
    read: number;
    added: number;
    unmatched: number;
    locked: number;
    badLines: number[];
  } | null;
};

const base = "/attendance";
export const listDevices = () => apiFetch<Device[]>(`${base}/devices`);
export const addDevice = (body: object) =>
  apiFetch<Device>(`${base}/devices`, { method: "POST", body });
export const updateDevice = (id: string, body: object) =>
  apiFetch<Device>(`${base}/devices/${id}`, { method: "PUT", body });
export const removeEnrolment = (id: string) =>
  apiFetch(`${base}/device-enrolments/${id}`, { method: "DELETE" });
export const listEnrolments = (q: ServerTableQuery) =>
  apiFetch<ServerPage<Enrolment>>(
    `${base}/device-enrolments${buildQueryString(q)}`,
  );
export const addEnrolment = (body: object) =>
  apiFetch(`${base}/device-enrolments`, { method: "POST", body });
export const listWaiting = () =>
  apiFetch<Waiting[]>(`${base}/device-reads/waiting`);
export const applyWaiting = (deviceId: string) =>
  apiFetch<{ added: number }>(`${base}/devices/${deviceId}/apply`, {
    method: "POST",
  });
export const uploadLog = (deviceId: string, log: string) =>
  apiFetch<{ jobId: string }>(`${base}/device-imports`, {
    method: "POST",
    body: { deviceId, log },
  });
export const importStatus = (jobId: string) =>
  apiFetch<ImportStatus>(`${base}/device-imports/${jobId}`);

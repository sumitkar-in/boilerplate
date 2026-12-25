import type { HrDocumentCategory } from "@boilerplate/contracts";
import { apiDownload, apiFetch } from "../../../core/api-client";

export type HrDocument = {
  id: string;
  category: HrDocumentCategory;
  title: string;
  fileName: string;
  expiresOn: string | null;
  sharedWithEmployee: boolean;
};

const base = (employeeId: string) => `/people/profiles/${employeeId}/documents`;

export const listDocuments = (employeeId: string) =>
  apiFetch<HrDocument[]>(base(employeeId));
export const uploadDocument = (employeeId: string, form: FormData) =>
  apiFetch<HrDocument>(base(employeeId), { method: "POST", body: form });
export const downloadDocument = (employeeId: string, id: string) =>
  apiDownload(`${base(employeeId)}/${id}`);
export const removeDocument = (employeeId: string, id: string) =>
  apiFetch<{ ok: true }>(`${base(employeeId)}/${id}`, { method: "DELETE" });
export const shareDocument = (
  employeeId: string,
  id: string,
  shared: boolean,
) =>
  apiFetch<HrDocument>(`${base(employeeId)}/${id}/share`, {
    method: "PATCH",
    body: { shared },
  });

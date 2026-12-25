import { apiDownload, apiFetch } from "../../../core/api-client";

export type MyPayslip = {
  runId: string;
  month: string;
  kind: string;
  currency: string;
  netMinor: string;
};
export type DeclaredItem = {
  code: string;
  declaredMinor: string;
  approvedMinor: string | null;
};
export type RentPeriod = {
  id: string;
  fromMonth: string;
  toMonth: string;
  monthlyRentMinor: string;
  approvedRentMinor: string | null;
  city: string;
  hasLandlordPan: boolean;
};
export type Proof = { id: string; claim: string; fileName: string };
export type Declaration = {
  id: string | null;
  employeeId: string;
  taxYear: number;
  status: "draft" | "submitted" | "verified" | null;
  regime: "new" | "old" | null;
  catalogue: Array<{ code: string; label: string; limitMinor?: string }>;
  cities: string[];
  previousIncomeMinor: string;
  previousTdsMinor: string;
  items: DeclaredItem[];
  rent: RentPeriod[];
  proofs: Proof[];
};
export type DeclarationRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  taxYear: number;
  status: "draft" | "submitted" | "verified";
  regime: string | null;
  previousIncomeMinor: string;
  previousTdsMinor: string;
};

export const myPayslips = () => apiFetch<MyPayslip[]>("/payroll/me/payslips");
export const myPayslipPdf = (runId: string) =>
  apiDownload(`/payroll/me/payslips/${runId}/pdf`);
export const myDeclaration = (year?: number) =>
  apiFetch<Declaration>(
    `/payroll/me/declaration${year ? `?taxYear=${year}` : ""}`,
  );
export const saveMyDeclaration = (body: object) =>
  apiFetch<Declaration>("/payroll/me/declaration", { method: "PUT", body });
export const listDeclarations = (year: number) =>
  apiFetch<DeclarationRow[]>(`/payroll/declarations?taxYear=${year}`);
export const declarationOf = (employeeId: string, year: number) =>
  apiFetch<Declaration>(
    `/payroll/employees/${employeeId}/declaration?taxYear=${year}`,
  );
export const verifyDeclaration = (id: string, body: object) =>
  apiFetch<unknown>(`/payroll/declarations/${id}/verify`, {
    method: "POST",
    body,
  });
export const reopenDeclaration = (id: string) =>
  apiFetch<unknown>(`/payroll/declarations/${id}/reopen`, { method: "POST" });

export const addProof = (year: number, claim: string, file: File) => {
  const form = new FormData();
  form.append("year", String(year));
  form.append("claim", claim);
  form.append("file", file);
  return apiFetch<Proof[]>("/payroll/me/declaration/proofs", {
    method: "POST",
    body: form,
  });
};
export const removeProof = (id: string) =>
  apiFetch<unknown>(`/payroll/me/declaration/proofs/${id}`, {
    method: "DELETE",
  });
export const myProof = (id: string) =>
  apiDownload(`/payroll/me/declaration/proofs/${id}`);
export const proofFile = (id: string) =>
  apiDownload(`/payroll/declarations/proofs/${id}`);

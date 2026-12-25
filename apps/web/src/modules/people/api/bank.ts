import { apiFetch } from "../../../core/api-client";

export type HrBankChange = {
  id: string;
  approvalId: string | null;
  values: Array<{ kind: string; from: string | null; to: string }>;
};

export const getBankChange = (employeeId: string) =>
  apiFetch<{ change: HrBankChange | null }>(
    `/people/profiles/${employeeId}/bank-change`,
  );
export const decideBankChange = (
  approvalId: string,
  decision: "approve" | "reject",
) =>
  apiFetch<unknown>(`/approvals/requests/${approvalId}/${decision}`, {
    method: "POST",
    body: {},
  });

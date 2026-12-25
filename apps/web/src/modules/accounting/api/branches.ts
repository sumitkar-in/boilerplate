import type { BranchType } from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./index";

export type Branch = {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  branchType?: BranchType;
  city?: string | null;
  state?: string | null;
  pinCode?: string | null;
  phone?: string | null;
  email?: string | null;
  managerName?: string | null;
  taxRegistrationRef?: string | null;
  jurisdictionCode?: string | null;
  entityId?: string | null;
  isActive: boolean;
};

/** The server's largest page; a tenant's branch list is read in one request for pickers and code lookups. */
const BRANCH_PAGE = 500;

export const listBranches = (activeOnly: boolean) =>
  apiFetch<ListResult<Branch>>(
    `/org/branches${buildQueryString({
      limit: BRANCH_PAGE,
      ...(activeOnly && {
        filters: JSON.stringify([
          { field: "isActive", operator: "equals", value: "true" },
        ]),
      }),
    })}`,
  ).then((page) => page.rows);

/** Whether the current user is limited to some branches (ADR 0092), and which. */
export type BranchAccess = { restricted: boolean; branchIds: string[] };
export const getMyBranchAccess = () =>
  apiFetch<BranchAccess>("/org/me/branches");

export type UserBranches = {
  userId: string;
  branches: Array<{ id: string; code: string; name: string }>;
};
export const getUserBranches = (userId: string) =>
  apiFetch<UserBranches>(`/org/users/${userId}/branches`);
/** Replaces the list; an empty list removes the limit. */
export const replaceUserBranches = (userId: string, branchIds: string[]) =>
  apiFetch<UserBranches>(`/org/users/${userId}/branches`, {
    method: "PUT",
    body: { branchIds },
  });

export type BranchInput = {
  code?: string;
  name: string;
  address?: string | null;
  branchType?: BranchType;
  city?: string | null;
  state?: string | null;
  pinCode?: string | null;
  phone?: string | null;
  email?: string | null;
  managerName?: string | null;
  taxRegistrationRef?: string | null;
  jurisdictionCode?: string | null;
  entityId?: string | null;
  isActive?: boolean;
};
export const listBranchPage = (p: { limit: number; offset: number }) =>
  apiFetch<ListResult<Branch>>(
    `/org/branches${buildQueryString({ ...p, sortBy: "code" })}`,
  );
export const createBranch = (input: BranchInput) =>
  apiFetch<Branch>("/org/branches", { method: "POST", body: input });
export const updateBranch = (id: string, input: Omit<BranchInput, "code">) =>
  apiFetch<Branch>(`/org/branches/${id}`, { method: "PATCH", body: input });

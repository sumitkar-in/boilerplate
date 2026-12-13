import { buildQueryString } from "@boilerplate/ui-common";
import { apiDownload, apiFetch } from "../../../core/api-client";

export type ListResult<T> = {
  rows: T[];
  total: number;
  limit: number;
  offset: number;
};
export type ListParams = {
  search?: string;
  filters?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  limit?: number;
  offset?: number;
};

type Base = { id: string; createdAt: string; updatedAt: string };
export type Account = Base & {
  name: string;
  industry: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  accountingPartyId: string | null;
};
export type Contact = Base & {
  name: string;
  email: string | null;
  phone: string | null;
  title: string | null;
  accountId: string | null;
};
export type Lead = Base & {
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  source: string | null;
  status: string;
  convertedAccountId: string | null;
};
export type Pipeline = Base & { name: string; isDefault: boolean };
export type Stage = Base & {
  pipelineId: string;
  name: string;
  position: number;
  probability: number;
  isWon: boolean;
  isLost: boolean;
};
export type Deal = Base & {
  title: string;
  accountId: string | null;
  pipelineId: string;
  stageId: string;
  /** Minor units as a string. */
  amountMinor: string;
  currency: string;
  status: string;
};
export type BoardStage = Stage & {
  deals: Deal[];
  totals: Array<{ currency: string; minor: string }>;
};
export type Board = { pipeline: Pipeline; stages: BoardStage[] };
export type Note = Base & {
  body: string;
  entityType: string;
  entityId: string;
  createdBy: string | null;
};
export type Activity = Base & {
  type: string;
  subject: string;
  dueAt: string | null;
  done: boolean;
  entityType: string;
  entityId: string;
};
export type EntityType = "account" | "contact" | "lead" | "deal";

export type ConvertLeadInput = {
  accountName?: string;
  createContact?: boolean;
  deal?: {
    title: string;
    pipelineId: string;
    stageId: string;
    amountMinor: string;
    currency: string;
  };
};

export function crudApi<T extends { id: string }, I extends object>(
  path: string,
) {
  return {
    list: (params: ListParams = {}) =>
      apiFetch<ListResult<T>>(`${path}${buildQueryString(params)}`),
    create: (input: I) => apiFetch<T>(path, { method: "POST", body: input }),
    update: (id: string, input: Partial<I>) =>
      apiFetch<T>(`${path}/${id}`, { method: "PATCH", body: input }),
    remove: (id: string) =>
      apiFetch<{ ok: true }>(`${path}/${id}`, { method: "DELETE" }),
  };
}

export const accountsApi = crudApi<Account, Record<string, unknown>>(
  "/crm/accounts",
);
export const contactsApi = crudApi<Contact, Record<string, unknown>>(
  "/crm/contacts",
);
export const leadsApi = crudApi<Lead, Record<string, unknown>>("/crm/leads");
export const pipelinesApi = crudApi<Pipeline, Record<string, unknown>>(
  "/crm/pipelines",
);
export const stagesApi = crudApi<Stage, Record<string, unknown>>("/crm/stages");
export const dealsApi = crudApi<Deal, Record<string, unknown>>("/crm/deals");
export const notesApi = crudApi<
  Note,
  { body: string; entityType: EntityType; entityId: string }
>("/crm/notes");
export const activitiesApi = crudApi<Activity, Record<string, unknown>>(
  "/crm/activities",
);

export const getBoard = (pipelineId: string) =>
  apiFetch<Board>(`/crm/pipelines/${pipelineId}/board`);
export const moveDeal = (id: string, stageId: string, afterId?: string) =>
  apiFetch<Deal>(`/crm/deals/${id}/move`, {
    method: "POST",
    body: { stageId, afterId },
  });
export const convertLead = (id: string, input: ConvertLeadInput) =>
  apiFetch<{ account: Account }>(`/crm/leads/${id}/convert`, {
    method: "POST",
    body: input,
  });

export type CsvResource = "accounts" | "contacts" | "leads" | "deals";
export type CsvJob = { state: string; error?: string; result?: unknown };
export type CsvImportSummary = { created: number; skipped: number };

export const startCsvExport = (resource: CsvResource, query: ListParams) =>
  apiFetch<{ jobId: string }>("/crm/csv/export", {
    method: "POST",
    body: { resource, query },
  });
export const startCsvImport = (
  resource: Exclude<CsvResource, "deals">,
  csv: string,
) =>
  apiFetch<{ jobId: string }>("/crm/csv/import", {
    method: "POST",
    body: { resource, csv },
  });
export const downloadCsv = (jobId: string) =>
  apiDownload(`/crm/csv/jobs/${jobId}/download`);

/** Polls a CSV job until it settles; throws on failure or timeout. */
export async function waitForCsvJob(
  jobId: string,
  timeoutMs = 120_000,
): Promise<CsvJob> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await apiFetch<CsvJob>(`/crm/csv/jobs/${jobId}`);
    if (job.state === "completed") return job;
    if (job.state === "failed") throw new Error(job.error ?? "Job failed");
    if (Date.now() > deadline) throw new Error("Timed out waiting for the job");
    await new Promise((r) => setTimeout(r, 1000));
  }
}

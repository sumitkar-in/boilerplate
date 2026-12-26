import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type { PayrollRunStatus } from "@boilerplate/contracts";
import { apiDownload, apiFetch } from "../../../core/api-client";

const PICKER_PAGE = 500;
const POLL_MS = 1000;
const POLL_TIMEOUT_MS = 60_000;

export type ListResult<T> = { rows: T[]; total: number };

export type PayComponent = {
  id: string;
  code: string;
  name: string;
  kind: "earning" | "deduction" | "employer";
  calc: "fixed" | "formula" | "statutory";
  formula: string | null;
  statutory: string | null;
  taxable: boolean;
  countsInGross: boolean;
  prorate: boolean;
  expenseLedgerId: string | null;
  payableLedgerId: string | null;
  isActive: boolean;
};
export type PayStructure = {
  id: string;
  code: string;
  name: string;
  componentIds: string[];
};
export type PayRun = {
  employeeName?: string | null;
  payBy?: string | null;
  id: string;
  month: string;
  kind: string;
  status: PayrollRunStatus;
  currency: string;
  totalGrossMinor: string;
  totalNetMinor: string;
  totalEmployerMinor: string;
  preparedBy: string | null;
};
export type PayLine = {
  id: string;
  componentCode: string;
  componentName: string;
  kind: string;
  amountMinor: string;
};
export type PaySlip = {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  payableDays: number;
  unpaidDays: number;
  grossMinor: string;
  deductionsMinor: string;
  netMinor: string;
  warnings: Array<{ code: string; message: string }>;
  lines: PayLine[];
  hold: { reason: string; releasedAt: string | null } | null;
};
export type LoanRecovery = {
  id: string;
  employeeId: string;
  loanAccountNo: string;
  amountMinor: string;
  appliedAt: string | null;
};
export type PayRunDetail = PayRun & {
  payslips: PaySlip[];
  loanRecoveries: LoanRecovery[];
  paymentBatches: Array<{
    id: string;
    createdAt: string;
    employeeIds: string[];
  }>;
};
export type RecoveryOutcome = {
  applied: number;
  failed: Array<{ loanAccountNo: string; message: string }>;
};
export type PayAdjustment = {
  id: string;
  employeeId: string;
  kind: string;
  amountMinor: string;
  currency: string;
  reason: string;
  month: string;
  appliedRunId: string | null;
};
export type PayRule = {
  id: string;
  key: string;
  value: unknown;
  effectiveFrom: string;
  verified: boolean;
  source: string | null;
};
export type PayrollSettings = {
  complianceAlertEmails: string[];
  complianceAlertDays: number;
  roundingMode: string;
  tdsRegime: string;
  fyStartMonth: number;
  proofCutoffMonth: number | null;
  employerTan: string | null;
  employerPan: string | null;
  ptState: string;
  separateApprover: boolean;
  netPayableLedgerId: string | null;
  loanRecoveryLedgerId: string | null;
  advanceLedgerId: string | null;
  advanceMaxInstalments: number;
  weeklyPayPercent: number;
};
export type Ledger = { id: string; code: string; name: string };
export type Payee = {
  employeeId: string;
  employeeCode: string;
  name: string;
  leavingDate?: string | null;
};
export const prepareSettlement = (employeeId: string, exitReason?: string) =>
  post<{ id: string }>("/payroll/settlements", {
    employeeId,
    exitReason: exitReason || undefined,
  });
export type Assignment = {
  id: string;
  structureId: string;
  effectiveFrom: string;
  increaseMinor: string;
  currency: string;
  payBasis: string;
  payFrequency: string;
  pensionExempt?: boolean;
  wageCategory?: string | null;
};

const post = <T>(path: string, body: object = {}) =>
  apiFetch<T>(path, { method: "POST", body });

export const listRuns = (q: ServerTableQuery) =>
  apiFetch<ListResult<PayRun>>(`/payroll/runs${buildQueryString(q)}`);
export const getRun = (id: string) =>
  apiFetch<PayRunDetail>(`/payroll/runs/${id}`);
export const prepareRun = (
  month: string,
  unpaid: object[],
  supplementary = false,
) => post<PayRunDetail>("/payroll/runs", { month, unpaid, supplementary });
export const approveRun = (id: string, idempotencyKey: string) =>
  post<{ recoveries: RecoveryOutcome }>(`/payroll/runs/${id}/approve`, {
    idempotencyKey,
  });
export const applyRecoveries = (id: string) =>
  post<RecoveryOutcome>(`/payroll/runs/${id}/apply-recoveries`);
export const lockRun = (id: string) => post(`/payroll/runs/${id}/lock`);
export const payslipPdf = (runId: string, employeeId: string) =>
  apiDownload(`/payroll/runs/${runId}/payslips/${employeeId}/pdf`);

type Job = { state: string; error: string | null };
/** The file is built by the worker: queue it, poll until it is ready, then fetch it. */
async function fileFrom(path: string, body?: object): Promise<Blob> {
  const { jobId } = await post<{ jobId: string }>(path, body);
  return fileOf(jobId);
}

async function fileOf(jobId: string): Promise<Blob> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  for (;;) {
    const job = await apiFetch<Job>(`/payroll/jobs/${jobId}`);
    if (job.state === "completed")
      return apiDownload(`/payroll/jobs/${jobId}/download`);
    if (job.state === "failed") throw new Error(job.error ?? "Job failed");
    if (Date.now() > deadline) throw new Error("Timed out");
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

/** A new file for everyone not yet in one, or an earlier batch's file again. */
export const paymentFile = (runId: string) =>
  fileFrom(`/payroll/runs/${runId}/payment-file`);
export const paymentFileAgain = (runId: string, batchId: string) =>
  fileFrom(`/payroll/runs/${runId}/payment-batches/${batchId}/file`);

export const weeklyFile = (weekStart: string, ledgerId: string) =>
  fileFrom("/payroll/weekly/payment-file", { weekStart, ledgerId });
export const weeklyFileAgain = (batchId: string) =>
  fileFrom(`/payroll/weekly/batches/${batchId}/file`);

export const listComponents = () =>
  apiFetch<PayComponent[]>("/payroll/components");
export const saveComponent = (id: string | null, body: object) =>
  id
    ? apiFetch<PayComponent>(`/payroll/components/${id}`, {
        method: "PATCH",
        body,
      })
    : post<PayComponent>("/payroll/components", body);
export const listStructures = () =>
  apiFetch<PayStructure[]>("/payroll/structures");
export const createStructure = (body: object) =>
  post<PayStructure>("/payroll/structures", body);

export const listPayees = (q: ServerTableQuery) =>
  apiFetch<ListResult<Payee>>(`/people/profiles${buildQueryString(q)}`);
export const payHistory = (employeeId: string) =>
  apiFetch<Assignment[]>(`/payroll/employees/${employeeId}/assignments`);
export const assignPay = (employeeId: string, body: object) =>
  post(`/payroll/employees/${employeeId}/assignments`, body);

export const listAdjustments = () =>
  apiFetch<PayAdjustment[]>("/payroll/adjustments");
export const createAdjustment = (body: object) =>
  post("/payroll/adjustments", body);

export const getSettings = () => apiFetch<PayrollSettings>("/payroll/settings");
export const putSettings = (body: object) =>
  apiFetch<PayrollSettings>("/payroll/settings", { method: "PUT", body });
export const listRules = () => apiFetch<PayRule[]>("/payroll/rules");
export const installRules = () =>
  post<{ installed: number }>("/payroll/rules/install");
export type ShiftAllowance = {
  perDayMinor: Record<string, string>;
  counts?: unknown;
};
/** Shifts belong to Attendance; without it there are none to pay for. */
export const allShifts = () =>
  apiFetch<Array<{ id: string; name: string }>>("/attendance/shifts");
export const addRule = (body: object) => post("/payroll/rules", body);

export const allLedgers = () =>
  apiFetch<ListResult<Ledger>>(
    `/accounting/ledgers${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);
export const allPayees = () =>
  apiFetch<ListResult<Payee>>(
    `/people/profiles${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);

export type RunSummary = {
  byDepartment: Breakdown[];
  byBranch: Breakdown[];
  employees: number;
  components: Array<{
    code: string;
    name: string;
    kind: string;
    amount: string;
    people: number;
  }>;
  tieOut: { balanced: boolean; netFromPayslipsMinor: string };
};
export const getRunSummary = (id: string) =>
  apiFetch<RunSummary>(`/payroll/runs/${id}/summary`);

export const holdPay = (runId: string, employeeId: string, reason: string) =>
  post(`/payroll/runs/${runId}/payslips/${employeeId}/hold`, { reason });
export const releasePay = (runId: string, employeeId: string, reason: string) =>
  post(`/payroll/runs/${runId}/payslips/${employeeId}/release`, { reason });

export const installComponents = () => post("/payroll/components/install", {});

export type StructureDefault = {
  id: string;
  scope: "grade" | "department";
  scopeId: string;
  structureId: string;
  effectiveFrom: string;
};
type Named = { id: string; name: string };
export const listStructureDefaults = () =>
  apiFetch<StructureDefault[]>("/payroll/structure-defaults");
export const setStructureDefault = (body: object) =>
  post("/payroll/structure-defaults", body);
export const listGrades = () =>
  apiFetch<ListResult<Named>>("/people/grades?limit=200");
export const listDepartments = () =>
  apiFetch<ListResult<Named>>("/departments?limit=200");
export const suggestedStructure = (employeeId: string, on: string) =>
  apiFetch<{ structureId: string | null }>(
    `/payroll/employees/${employeeId}/suggested-structure?on=${on}`,
  );

export const recalculate = (from: string, employeeIds: string[]) =>
  post<{ month: string; laterMonths: string[] }>("/payroll/recalculate", {
    from,
    employeeIds,
  });
export const salaryRegister = (runId: string) =>
  fileFrom(`/payroll/runs/${runId}/register`);
export type Breakdown = {
  id: string | null;
  people: number;
  grossMinor: string;
  deductionsMinor: string;
  netMinor: string;
  employerMinor: string;
};
export const listBranches = () =>
  apiFetch<ListResult<{ id: string; name: string }>>("/org/branches?limit=200");
export const discardRun = (runId: string) =>
  post(`/payroll/runs/${runId}/discard`, {});
export const lockLeaver = (
  employeeId: string,
  upTo: string,
  acceptAll = false,
) =>
  post(`/attendance/periods/${upTo.slice(0, 7)}/people/${employeeId}`, {
    upTo,
    acceptMissingPunches: acceptAll,
    acceptUnpaidOvertime: acceptAll,
  });
/** A large run comes as several files: the first answer says how many. */
export async function allPayslips(runId: string): Promise<Blob[]> {
  const files: Blob[] = [];
  for (let part = 1, parts = 1; part <= parts; part++) {
    const made = await post<{ jobId: string; parts: number }>(
      `/payroll/runs/${runId}/payslips-file?part=${part}`,
    );
    parts = made.parts;
    files.push(await fileOf(made.jobId));
  }
  return files;
}

/** The month's provident fund return, as the portal takes it. */
export const ecrFile = async (month: string, company?: string) => {
  const { jobId } = await post<{ jobId: string }>("/payroll/ecr", {
    month,
    company,
  });
  return fileOf(jobId);
};

/** The month's state insurance contribution sheet. */
export const esiReturnFile = async (month: string, company?: string) => {
  const { jobId } = await post<{ jobId: string }>("/payroll/esi-return", {
    month,
    company,
  });
  return fileOf(jobId);
};

export const tdsReturnFile = async (
  year: number,
  quarter: number,
  company?: string,
) => {
  const { jobId } = await post<{ jobId: string }>("/payroll/tds-return", {
    year,
    quarter,
    company,
  });
  return fileOf(jobId);
};

export type ComplianceDue = { code: string; month: string; dueOn: string };
export const complianceDues = () =>
  apiFetch<{ installed: boolean; dues: ComplianceDue[] }>(
    "/payroll/compliance-dues",
  );

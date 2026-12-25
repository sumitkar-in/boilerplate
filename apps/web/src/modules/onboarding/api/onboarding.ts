import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type {
  OnboardingAssignee,
  OnboardingJourneyStatus,
  OnboardingLetterKind,
  OnboardingLetterStatus,
  OnboardingPolicyKind,
  OnboardingPolicyStatus,
  OnboardingReviewDecision,
  OnboardingTaskKind,
  OnboardingTaskStatus,
} from "@boilerplate/contracts";
import { apiDownload, apiFetch } from "../../../core/api-client";

export type Page<T> = { rows: T[]; total: number };
export type Task = {
  id: string;
  title: string;
  kind: OnboardingTaskKind;
  assignedTo: OnboardingAssignee;
  assigneeUserId: string | null;
  dueOn: string;
  startsAt: string | null;
  isRequired: boolean;
  status: OnboardingTaskStatus;
};
export type Journey = {
  id: string;
  employeeId: string;
  employeeName: string;
  joiningDate: string;
  status: OnboardingJourneyStatus;
};
export type JourneyDetail = Journey & {
  tasks: Task[];
  access: { status: "none" | "invited" | "active"; linked: boolean };
};
export type Step = {
  title: string;
  kind: OnboardingTaskKind;
  assignedTo: OnboardingAssignee;
  dueDays: number;
  isRequired: boolean;
};
export type Template = {
  id: string;
  name: string;
  description: string;
  tasks: Step[];
};
export type LetterTemplate = {
  id: string;
  kind: OnboardingLetterKind;
  name: string;
  body: string;
};
export type Letter = {
  id: string;
  employeeName: string;
  kind: OnboardingLetterKind;
  title: string;
  body: string;
  status: OnboardingLetterStatus;
  acceptedName: string | null;
};
export type Policy = {
  id: string;
  kind: OnboardingPolicyKind;
  title: string;
  body: string;
  version: number;
  status: OnboardingPolicyStatus;
  acceptedAt?: string | null;
};
export type Acceptance = {
  id: string;
  employeeName: string;
  acceptedName: string;
  acceptedAt: string;
};
export type FileReview = {
  id: string;
  title: string;
  category: string;
  fileName: string;
  decision: OnboardingReviewDecision | null;
  reason: string;
};
export type NumberRequest = {
  id: string;
  employeeName: string;
  kind: string;
  masked: string;
  status: string;
  reason: string;
};
export type HeldAsset = {
  id: string;
  name: string;
  acceptedAt: string | null;
};

const at = "/onboarding";
const mine = "/onboarding/me";
const get = <T>(path: string) => apiFetch<T>(path);
const send = <T = unknown>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body: object = {},
) => apiFetch<T>(path, { method, body });
const paged = <T>(path: string) => (q: Partial<ServerTableQuery> = {}) =>
  get<Page<T>>(`${path}${buildQueryString(q)}`);
/** Saves a new record, or replaces the one with this id. */
const save = (path: string, body: object, id?: string) =>
  id ? send("PUT", `${path}/${id}`, body) : send("POST", path, body);

export const listJourneys = paged<Journey>(`${at}/journeys`);
export const getJourney = (id: string) =>
  get<JourneyDetail>(`${at}/journeys/${id}`);
export const startJourney = (body: object) =>
  send("POST", `${at}/journeys`, body);
export const cancelJourney = (id: string) =>
  send("POST", `${at}/journeys/${id}/cancel`);
export const inviteJoiner = (id: string) =>
  send<{ status: string; link: string | null }>(
    "POST",
    `${at}/journeys/${id}/invite`,
  );
export const updateTask = (id: string, body: object) =>
  send("PATCH", `${at}/tasks/${id}`, body);

export const listTemplates = paged<Template>(`${at}/templates`);
export const saveTemplate = (body: object, id?: string) =>
  save(`${at}/templates`, body, id);
export const removeTemplate = (id: string) =>
  send("DELETE", `${at}/templates/${id}`);

export const listLetterTemplates = paged<LetterTemplate>(
  `${at}/letter-templates`,
);
export const saveLetterTemplate = (body: object, id?: string) =>
  save(`${at}/letter-templates`, body, id);
export const listLetters = paged<Letter>(`${at}/letters`);
export const issueLetter = (body: object) =>
  send("POST", `${at}/letters`, body);
export const withdrawLetter = (id: string) =>
  send("POST", `${at}/letters/${id}/withdraw`);
export const letterPdf = (id: string) =>
  apiDownload(`${at}/letters/${id}/pdf`);

export const listPolicies = paged<Policy>(`${at}/policies`);
export const savePolicy = (body: object, id?: string) =>
  save(`${at}/policies`, body, id);
export const publishPolicy = (id: string) =>
  send("POST", `${at}/policies/${id}/publish`);
export const revisePolicy = (id: string) =>
  send("POST", `${at}/policies/${id}/revise`);
export const listAcceptances = (id: string) =>
  paged<Acceptance>(`${at}/policies/${id}/acknowledgements`);

export const employeeFiles = (employeeId: string) =>
  get<{ rows: FileReview[] }>(`${at}/employees/${employeeId}/documents`);
export const reviewFile = (employeeId: string, id: string, body: object) =>
  send("PUT", `${at}/employees/${employeeId}/documents/${id}/review`, body);
export const listNumberRequests = paged<NumberRequest>(
  `${at}/identifier-requests`,
);
export const revealNumber = (id: string) =>
  get<{ value: string }>(`${at}/identifier-requests/${id}/value`);
export const decideNumber = (id: string, body: object) =>
  send("POST", `${at}/identifier-requests/${id}/decision`, body);

export const myTasks = () =>
  get<{ linked: boolean; rows: Task[] }>(`${mine}/tasks`);
export const finishTask = (id: string) =>
  send("POST", `${mine}/tasks/${id}/done`);
export const myPersonal = () =>
  get<{ personal: Record<string, string | null> | null }>(`${mine}/personal`);
export const saveMyPersonal = (body: object) =>
  send("PUT", `${mine}/personal`, body);
export const saveMyAddress = (body: object) =>
  send("PUT", `${mine}/address`, body);
export const addMyRelation = (body: object) =>
  send("POST", `${mine}/relations`, body);
export const myFiles = () => get<{ rows: FileReview[] }>(`${mine}/documents`);
export const uploadMyFile = (form: FormData) =>
  apiFetch<unknown>(`${mine}/documents`, { method: "POST", body: form });
export const myNumberRequests = paged<NumberRequest>(
  `${mine}/identifier-requests`,
);
export const requestNumber = (body: object) =>
  send("POST", `${mine}/identifier-requests`, body);
export const myLetters = paged<Letter>(`${mine}/letters`);
export const acceptLetter = (id: string, body: object) =>
  send("POST", `${mine}/letters/${id}/accept`, body);
export const myLetterPdf = (id: string) =>
  apiDownload(`${mine}/letters/${id}/pdf`);
export const myPolicies = () => get<{ rows: Policy[] }>(`${mine}/policies`);
export const acceptPolicy = (id: string, body: object) =>
  send("POST", `${mine}/policies/${id}/acknowledge`, body);
export const myAssets = () => get<{ rows: HeldAsset[] }>(`${mine}/assets`);
export const receiveAsset = (id: string, body: object) =>
  send("POST", `${mine}/assets/${id}/receipt`, body);

export const employees = () =>
  get<{ rows: { id: string; name: string }[] }>(
    "/employees?limit=500&sortBy=name",
  ).then((r) => r.rows);

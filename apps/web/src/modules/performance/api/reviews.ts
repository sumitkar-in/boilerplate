import type {
  AssessorKind,
  Competency,
  Rating,
  RatingLevel,
  ReviewStatus,
} from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type ReviewRow = {
  id: string;
  cycle: string;
  status: ReviewStatus;
  employeeName: string;
};
export type Task = {
  id: string;
  reviewId: string;
  kind: AssessorKind;
  employeeName: string;
  cycle: string;
  ratings: Rating[];
  comment: string;
  scale: RatingLevel[];
  competencies: Competency[];
};
export type MyReviews = {
  own: ReviewRow[];
  toManage: ReviewRow[];
  toWrite: Task[];
};
export type Review = {
  id: string;
  status: ReviewStatus;
  employeeName: string;
  viewer: "employee" | "manager" | "hr";
  finalScore: number | null;
  goalScore: number | null;
  cycle: { name: string; competencies: Competency[] };
  assessments: {
    id: string;
    kind: AssessorKind;
    assessorName: string;
    ratings: Rating[];
    comment: string;
    submittedAt: string | null;
  }[];
  feedback: {
    responses: number;
    score: number | null;
    comments: string[];
  } | null;
};
export type Cycle = {
  id: string;
  name: string;
  periodFrom: string;
  periodTo: string;
  counts: Partial<Record<ReviewStatus, number>>;
};
export type Setup = {
  levels: RatingLevel[];
  competencies: (Competency & { active: boolean })[];
};
/** HR reads and acts through its own routes. */
export type Actor = "own" | "hr";

const root = (actor: Actor) =>
  actor === "hr" ? "/performance" : "/performance/me";
const post = <T>(path: string, body: object = {}) =>
  apiFetch<T>(path, { method: "POST", body });

export const myReviews = () => apiFetch<MyReviews>("/performance/me/reviews");
export const getReview = (actor: Actor, id: string) =>
  apiFetch<Review>(`${root(actor)}/reviews/${id}`);
export const writeAssessment = (id: string, body: object) =>
  apiFetch(`/performance/me/assessments/${id}`, { method: "PUT", body });
export const addReviewer = (actor: Actor, id: string, body: object) =>
  post(`${root(actor)}/reviews/${id}/reviewers`, body);
export const submitReview = (actor: Actor, id: string) =>
  post(`${root(actor)}/reviews/${id}/submit`);

export const listCycles = () => apiFetch<Cycle[]>("/performance/cycles");
export const openCycle = (body: object) => post("/performance/cycles", body);
export const enrolCycle = (id: string) =>
  post(`/performance/cycles/${id}/enrol`);
export const releaseCycle = (id: string) =>
  post(`/performance/cycles/${id}/release`);
export const cycleReviews = (id: string) =>
  apiFetch<ReviewRow[]>(`/performance/cycles/${id}/reviews`);
export const getSetup = () => apiFetch<Setup>("/performance/setup");
export const saveScale = (levels: RatingLevel[]) =>
  apiFetch("/performance/scale", { method: "PUT", body: { levels } });
export const addCompetency = (name: string) =>
  post("/performance/competencies", { name });
export const setCompetency = (id: string, active: boolean) =>
  apiFetch(`/performance/competencies/${id}`, {
    method: "PUT",
    body: { active },
  });

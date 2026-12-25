import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type AiSummary = {
  days: number;
  currency: string;
  current: { netMinor: string; bills: string };
  previous: { netMinor: string; bills: string };
  top: Array<{ name: string; netMinor: string }>;
  aiEnabled: boolean;
};
export type Answer = {
  query: { kind: string; groupBy?: string; from: string; to: string };
  table: {
    currency: string;
    columns: Array<{ key: string; type: string }>;
    rows: Array<Record<string, string | number>>;
  };
};

export const getSummary = (date: string) =>
  apiFetch<AiSummary>(`/retail/ai/summary${buildQueryString({ date })}`);
export const getSummaryWords = (date: string) =>
  apiFetch<{ text: string | null }>("/retail/ai/summary/words", {
    method: "POST",
    body: { date },
  });
export const askReport = (question: string, date: string) =>
  apiFetch<Answer>("/retail/ai/ask", {
    method: "POST",
    body: { question, date },
  });

import type { NoteReason } from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type ReturnableItem = {
  itemNo: number;
  hsnCode: string | null;
  quantity: string | null;
  rateBp: number;
  taxableMinor: string;
  leftMinor: string;
};

export type Returnable = {
  voucherId: string;
  number: string | null;
  needsApproval: boolean;
  date: string;
  currency: string;
  items: ReturnableItem[];
};

export const returnable = (voucherId: string) =>
  apiFetch<Returnable>(`/accounting/notes/returnable/${voucherId}`);

type NoteBody = {
  originalVoucherId: string;
  date: string;
  reason: NoteReason;
  idempotencyKey: string;
  items: Array<{ itemNo: number; amountMinor: string }>;
};

export const createNote = (body: NoteBody) =>
  apiFetch<{ number: string }>("/accounting/notes", { method: "POST", body });

/** Sends a note for approval; it is posted when a second person agrees. */
export const raiseNote = (body: NoteBody) =>
  apiFetch<{ id: string }>("/accounting/notes/drafts", { method: "POST", body });

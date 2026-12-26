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
  date: string;
  currency: string;
  items: ReturnableItem[];
};

export const returnable = (voucherId: string) =>
  apiFetch<Returnable>(`/accounting/notes/returnable/${voucherId}`);

export const createNote = (body: {
  originalVoucherId: string;
  date: string;
  reason: NoteReason;
  idempotencyKey: string;
  items: Array<{ itemNo: number; amountMinor: string }>;
}) =>
  apiFetch<{ number: string }>("/accounting/notes", { method: "POST", body });

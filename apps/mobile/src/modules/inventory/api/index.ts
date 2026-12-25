import { apiFetch } from '../../../core/api-client';

/** One serial, IMEI or batch a number names, with where it is in stock now. */
export type Unit = {
  lotId: string;
  item: string;
  sku: string;
  lotNo: string;
  imei2: string | null;
  stock: Array<{ warehouseId: string; warehouse: string; quantity: string }>;
};

export type Movement = {
  documentId: string;
  number: string;
  date: string;
  narration: string | null;
  warehouse: string;
  quantity: string;
};

export const lookupUnits = (code: string) =>
  apiFetch<Unit[]>(`/inventory/lots/lookup?code=${encodeURIComponent(code)}`);

export const unitHistory = (lotId: string) =>
  apiFetch<Movement[]>(`/inventory/lots/${lotId}/history`);

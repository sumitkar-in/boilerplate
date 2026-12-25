import { apiFetch } from "../../../core/api-client";

export type MyAsset = {
  id: string;
  name: string;
  serialNumber: string | null;
  brand: string | null;
  model: string | null;
  receivedAt: string | null;
  acknowledgedAt: string | null;
};

export const getMyAssets = () => apiFetch<MyAsset[]>("/assets/mine");
export const acknowledgeAsset = (id: string) =>
  apiFetch(`/assets/mine/${id}/acknowledge`, { method: "POST" });

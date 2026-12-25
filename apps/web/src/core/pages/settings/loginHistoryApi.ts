import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../api-client";

export type LoginEvent = {
  id: string;
  email: string;
  outcome: "success" | "bad_password" | "bad_code" | "no_access";
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
};

export const listLogins = (everyone: boolean, limit: number, offset: number) =>
  apiFetch<{ rows: LoginEvent[]; total: number }>(
    `/auth/login-history${everyone ? "/all" : ""}${buildQueryString({ limit, offset })}`,
  );

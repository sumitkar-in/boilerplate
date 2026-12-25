import type { ActivityEntry, AttachmentSubject } from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

const BASE = "/accounting/activity";

export const listActivity = (
  subjectType: AttachmentSubject,
  subjectId: string,
) =>
  apiFetch<ActivityEntry[]>(
    `${BASE}${buildQueryString({ subjectType, subjectId })}`,
  );

export const addComment = (
  subjectType: AttachmentSubject,
  subjectId: string,
  body: string,
) =>
  apiFetch<{ id: string }>(`${BASE}/comments`, {
    method: "POST",
    body: { subjectType, subjectId, body },
  });

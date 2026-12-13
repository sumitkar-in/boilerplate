import type { SessionType, TenantRole } from "@boilerplate/contracts";
import { useTenant } from "./tenant-context";

export interface Access {
  /** Owner or admin of the tenant. */
  isAdmin: boolean;
  /** Impersonation sessions are read-only: the API treats them as a viewer. */
  isReadOnly: boolean;
  /** May use set-up and other admin-only actions (an admin in a normal, writable session). */
  canConfigure: boolean;
  /** May enter and post documents: an owner, admin or member in a normal session (not a viewer, not impersonating). */
  canWrite: boolean;
}

/** Pure so it can be tested and reused off-React. */
export function accessFor(
  role: TenantRole | null,
  sessionType: SessionType | null,
): Access {
  const isAdmin = role === "owner" || role === "admin";
  const isReadOnly = sessionType === "impersonation";
  const canWrite = !isReadOnly && (isAdmin || role === "member");
  return {
    isAdmin,
    isReadOnly,
    canConfigure: isAdmin && !isReadOnly,
    canWrite,
  };
}

/**
 * What the current session can do, for hiding buttons that would always be refused. This is a convenience
 * only: the server enforces every permission, and a missing button here never grants or removes access.
 */
export function useAccess(): Access {
  const { role, sessionType } = useTenant();
  return accessFor(role, sessionType);
}

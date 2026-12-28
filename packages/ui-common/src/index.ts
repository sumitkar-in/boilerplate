// Shared component library used by every frontend module (web + mobile).
// Promote a component here only once a second module needs it — see
// skills/frontend-module/SKILL.md.

// Web UI Building Block Components (web-only DOM components)
export * from './components';
export * from './components/PageShell';
export * from './dates';

// Shared API transport (web + mobile) — see skills/frontend-module/SKILL.md
export * from './api/http-client';
export * from './api/list-query';
export * from './api/query-string';

// Shared Hooks (web + mobile)
export { TenantReactContext, useTenant } from './hooks/tenant-context';
export type {
  AuthStatus,
  CurrentUser,
  LoginOutcome,
  TenantContextValue,
  TenantRole,
} from './hooks/tenant-context';
export type { SessionType } from '@boilerplate/contracts';
export { useApi } from './hooks/useApi';
export type { UseApiOptions, UseApiReturn } from './hooks/useApi';
export { useFeatureFlag } from './hooks/useFeatureFlag';
export { useAccess, accessFor } from './hooks/useAccess';
export type { Access } from './hooks/useAccess';
export { useAsyncData } from './hooks/useAsyncData';
export type { AsyncData } from './hooks/useAsyncData';
export { useServerTable } from './hooks/useServerTable';
export type { ServerTableQuery, ServerTableView, UseServerTableResult } from './hooks/useServerTable';

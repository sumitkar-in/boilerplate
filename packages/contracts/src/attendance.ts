/** Attendance: shifts, who works them, punches and the days computed from them. */

export const SHIFT_TARGETS = ["employee", "department", "branch", "default"] as const;
export type ShiftTarget = (typeof SHIFT_TARGETS)[number];

export const ATTENDANCE_ROLE_PERMISSIONS = {
  admin: ["attendance:*"],
  member: ["attendance:shifts:read"],
  viewer: ["attendance:shifts:read"],
} as const;

export const ATTENDANCE_STATUSES = [
  "present",
  "half_day",
  "absent",
  "leave",
  "holiday",
  "weekly_off",
  "missing_punch",
  "not_tracked",
  "pending",
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** How a punch was made. */
export const PUNCH_SELF_SOURCES = ["web", "mobile"] as const;
export type PunchSource =
  | (typeof PUNCH_SELF_SOURCES)[number]
  | "qr"
  | "device"
  | "manual"
  | "import"
  | "correction";

export const ATTENDANCE_REQUEST_KINDS = [
  "regularisation",
  "on_duty",
  "work_from_home",
  "outdoor",
  "shift_change",
  "shift_swap",
  "overtime",
] as const;
export type AttendanceRequestKind = (typeof ATTENDANCE_REQUEST_KINDS)[number];

/** What a terminal at a door reads. The terminal does the matching; no template ever reaches us (ADR 0118). */
export const ATTENDANCE_DEVICE_KINDS = ["fingerprint", "face", "card"] as const;
export type AttendanceDeviceKind = (typeof ATTENDANCE_DEVICE_KINDS)[number];

export const ATTENDANCE_DEVICE_LIMITS = {
  /** An exported log uploaded in the browser. */
  fileBytes: 5_000_000,
  /** One push from a collector, under the default request size. */
  pushBytes: 90_000,
} as const;

/** All a device collector's API key needs: it can send terminal logs and nothing else. */
export const ATTENDANCE_COLLECTOR_PERMISSIONS = ["attendance:devices:create"] as const;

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

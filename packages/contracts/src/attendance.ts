/** Attendance: shifts, who works them, punches and the days computed from them. */

export const SHIFT_TARGETS = ["employee", "department", "branch", "default"] as const;
export type ShiftTarget = (typeof SHIFT_TARGETS)[number];

export const ATTENDANCE_ROLE_PERMISSIONS = {
  admin: ["attendance:*"],
  member: ["attendance:shifts:read"],
  viewer: ["attendance:shifts:read"],
} as const;

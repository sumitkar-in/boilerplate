const DEFAULTS = {
  TASKS_FORM_RATE_LIMIT: 10,
  TASKS_FORM_PENDING_LIMIT: 200,
};

const setting = (name: keyof typeof DEFAULTS) => {
  const value = Number(process.env[name] ?? DEFAULTS[name]);
  return Number.isInteger(value) && value > 0 ? value : DEFAULTS[name];
};

/** Bounds on public request forms: calls a minute from one address, and undecided requests a form may hold. */
export const taskFormLimits = () => ({
  perMinute: setting('TASKS_FORM_RATE_LIMIT'),
  pending: setting('TASKS_FORM_PENDING_LIMIT'),
});

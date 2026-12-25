const DEFAULTS = {
  STORE_HOOK_MAX_BYTES: 1_048_576,
  STORE_HOOK_RATE_LIMIT: 300,
};

const setting = (name: keyof typeof DEFAULTS) => {
  const value = Number(process.env[name] ?? DEFAULTS[name]);
  return Number.isInteger(value) && value > 0 ? value : DEFAULTS[name];
};

/** Limits for deliveries from online shops: body size, and calls a minute from one address. */
export const storeHookLimits = () => ({
  maxBytes: setting('STORE_HOOK_MAX_BYTES'),
  perMinute: setting('STORE_HOOK_RATE_LIMIT'),
});

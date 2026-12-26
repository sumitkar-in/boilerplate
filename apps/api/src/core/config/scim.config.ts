const DEFAULTS = {
  SCIM_RATE_LIMIT: 600,
  SCIM_PAGE_SIZE: 200,
  SCIM_BODY_BYTES: 1_048_576,
};

const setting = (name: keyof typeof DEFAULTS) => {
  const value = Number(process.env[name] ?? DEFAULTS[name]);
  return Number.isInteger(value) && value > 0 ? value : DEFAULTS[name];
};

/** Bounds on directory provisioning: calls a minute for one company, and the largest page of a list. */
export const scimLimits = () => ({
  perMinute: setting('SCIM_RATE_LIMIT'),
  pageSize: setting('SCIM_PAGE_SIZE'),
  bodyBytes: setting('SCIM_BODY_BYTES'),
});

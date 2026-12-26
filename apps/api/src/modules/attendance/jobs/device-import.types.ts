export const DEVICE_IMPORT_QUEUE = 'attendance-device-import';

export type DeviceImportJobData = {
  tenant: { tenantId: string; tenantSlug: string; schemaName: string };
  /** Who uploaded, so their branch limits still apply in the worker. */
  userId: string;
  permissions: string[];
  deviceId: string;
  log: string;
};

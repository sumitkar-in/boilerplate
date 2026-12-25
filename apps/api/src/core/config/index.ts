import { aiConfig } from './ai.config';
import { appConfig } from './app.config';
import { savedViewsConfig } from './saved-views.config';
import { attachmentsConfig } from './attachments.config';
import { auditConfig } from './audit.config';
import { authConfig } from './auth.config';
import { databaseConfig } from './database.config';
import { loggingConfig } from './logging.config';
import { mailConfig } from './mail.config';
import { paymentConfig } from './payment.config';
import { pdfConfig } from './pdf.config';
import { piiConfig } from './pii.config';
import { redisConfig } from './redis.config';
import { storageConfig } from './storage.config';
import { tenantConfig } from './tenant.config';

export * from './ai.config';
export * from './app.config';
export * from './attachments.config';
export * from './saved-views.config';
export * from './audit.config';
export * from './auth.config';
export * from './database.config';
export * from './logging.config';
export * from './mail.config';
export * from './nestlens-access';
export * from './pdf.config';
export * from './pii.config';
export * from './redis.config';
export * from './storage.config';
export * from './tenant.config';
export * from './env.validation';
export * from './static-env';

/** Every namespaced config, for ConfigModule.forRoot({ load }). */
export const configLoaders = [
  aiConfig,
  appConfig,
  attachmentsConfig,
  savedViewsConfig,
  auditConfig,
  authConfig,
  databaseConfig,
  loggingConfig,
  mailConfig,
  paymentConfig,
  pdfConfig,
  piiConfig,
  redisConfig,
  storageConfig,
  tenantConfig,
];

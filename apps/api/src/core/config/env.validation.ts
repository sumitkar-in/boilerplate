import 'reflect-metadata';
import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
  IsNumber,
  Matches,
} from 'class-validator';

/**
 * Whole-process env contract, enforced once at bootstrap via
 * ConfigModule.forRoot({ validate }). Every variable the API or worker
 * reads must be declared here — the namespaced config files under this
 * directory are the only other place allowed to touch process.env.
 *
 * Defaults here mirror .env.example; keep the two in sync.
 */
export class EnvSchema {
  @IsIn(['development', 'test', 'production'])
  @IsOptional()
  NODE_ENV = 'development';

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  PORT = 3000;

  @IsString()
  DATABASE_URL!: string;

  @IsString()
  @IsOptional()
  REDIS_URL = 'redis://localhost:6379';

  /** When the accounting books verifier runs (cron, server time). */
  @IsString()
  @IsOptional()
  ACCOUNTING_VERIFY_CRON = '0 2 * * *';

  @IsOptional()
  @IsString()
  ACCOUNTING_REMINDER_CRON = '0 3 * * *';

  /** When the worker makes the recurring accounting entries that are due. */
  @IsOptional()
  @IsString()
  ACCOUNTING_RECURRING_CRON = '15 * * * *';

  /** The most missed dates one recurring entry catches up in one sweep. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  ACCOUNTING_RECURRING_CATCH_UP = 24;

  /** How far a GSTR-2B amount (minor units) or date may differ and still match the books. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ACCOUNTING_GSTR2B_TOLERANCE_MINOR = 100;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ACCOUNTING_GSTR2B_DATE_TOLERANCE_DAYS = 0;

  /** When the worker looks for approvals due a reminder or an escalation. */
  @IsOptional()
  @IsString()
  APPROVALS_SWEEP_CRON = '0 * * * *';

  @IsOptional()
  @IsString()
  PEOPLE_JOB_CHANGES_CRON = '15 * * * *';

  /** When the worker posts leave accrual, year-end close and lapsing. */
  @IsOptional()
  @IsString()
  LEAVE_ACCRUAL_CRON = '0 1 * * *';

  /** When the worker emails reminders of statutory deposit dates. */
  @IsOptional()
  @IsString()
  PAYROLL_REMINDER_CRON = '0 3 * * *';

  /** When the worker rebuilds recent attendance days, and how far back. */
  @IsOptional()
  @IsString()
  ATTENDANCE_DAYS_CRON = '30 1 * * *';

  @IsOptional()
  @IsString()
  ATTENDANCE_RECALC_DAYS = '3';

  /** When the inventory stock verifier runs (cron, server time). */
  @IsString()
  @IsOptional()
  INVENTORY_VERIFY_CRON = '0 3 * * *';

  /** When the worker raises the recurring invoices that have fallen due. */
  @IsString()
  SALES_RECURRING_CRON = '0 */6 * * *';

  /** When the worker mails newly low stock. */
  @IsString()
  @IsOptional()
  LOW_STOCK_CRON = '0 7 * * *';

  /** When the worker mails supplier bills that are falling due. */
  @IsString()
  @IsOptional()
  SUPPLIER_REMINDER_CRON = '30 7 * * *';

  /** When the worker mails scheduled reports. */
  @IsString()
  @IsOptional()
  REPORT_SCHEDULE_CRON = '0 6 * * *';

  /** When the worker sends changed customers to a connected CRM. */
  @IsString()
  @IsOptional()
  CRM_SYNC_CRON = '0 * * * *';

  /** When the worker sends customers their due, overdue and receipt emails. */
  @IsString()
  CUSTOMER_MESSAGE_CRON = '0 9 * * *';

  /** Requests one API key may make per minute. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  API_KEY_RATE_LIMIT: number = 120;

  /** Limits on supporting documents; defaults are in attachments.config.ts. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  ATTACHMENT_MAX_BYTES?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  ATTACHMENT_MAX_PER_RECORD?: number;

  /** Limits on saved list views; defaults are in saved-views.config.ts. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  SAVED_VIEWS_MAX_PER_LIST?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  SAVED_VIEWS_MAX_STATE_CHARS?: number;

  /** When the worker asks providers about unpaid payment links. */
  @IsString()
  @IsOptional()
  PAYMENT_LINK_CRON = '*/10 * * * *';

  /** Daily task due reminders, and how far ahead of the due date they are sent. */
  @IsString()
  @IsOptional()
  TASKS_REMINDER_CRON = '0 7 * * *';

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  TASKS_REMINDER_LEAD_HOURS = 24;

  /** How often the reminders people set for themselves are looked for. */
  @IsString()
  @IsOptional()
  TASKS_PERSONAL_REMINDER_CRON = '* * * * *';

  /** How often time-triggered task rules are checked. */
  @IsOptional()
  @IsString()
  TASKS_RULE_CRON = '*/15 * * * *';

  /** How many rules may follow one another before the chain stops. */
  @IsOptional()
  @IsInt()
  @Min(1)
  TASKS_RULE_MAX_DEPTH = 3;

  /** How often repeating tasks that have come due are made. */
  @IsString()
  @IsOptional()
  TASKS_RECURRENCE_CRON = '0 * * * *';

  /** Workload planning: working hours in a day. */
  @Transform(({ value }) => Number(value))
  @IsNumber()
  @Min(1)
  @Max(24)
  @IsOptional()
  TASKS_CAPACITY_HOURS_PER_DAY = 8;

  /** Days of the week off (0 Sunday to 6 Saturday) where the Leave module is not on. */
  @IsString()
  @Matches(/^[0-6](,[0-6])*$/)
  @IsOptional()
  TASKS_CAPACITY_WEEKLY_OFF = '0,6';

  /** Public request forms: calls a minute from one address. */
  @IsOptional()
  @IsInt()
  @Min(1)
  TASKS_FORM_RATE_LIMIT?: number;

  /** Undecided requests one form may hold from people without an account. */
  @IsOptional()
  @IsInt()
  @Min(1)
  TASKS_FORM_PENDING_LIMIT?: number;
  SCIM_RATE_LIMIT?: number;
  SCIM_PAGE_SIZE?: number;
  SCIM_BODY_BYTES?: number;

  /** Event relay: attempts before an event is dead-lettered. */
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  EVENTS_MAX_ATTEMPTS = 8;

  /** Event relay: how long a claimed event stays leased to one worker (ms). */
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1000)
  @IsOptional()
  EVENTS_LEASE_MS = 120_000;

  /** Event relay: how often the worker sweeps tenants for due events (ms). */
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1000)
  @IsOptional()
  EVENTS_RELAY_SWEEP_MS = 30_000;

  /** Event relay: first retry delay (ms); each retry doubles it up to the cap. */
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  EVENTS_BACKOFF_BASE_MS = 5000;

  /** Event relay: longest retry delay (ms). */
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  EVENTS_BACKOFF_CAP_MS = 1_800_000;

  /** Shortest reason accepted where a reason is required (reopening a period, and the like). */
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  REASON_MIN_LENGTH = 3;

  /** Prefix of the code given to a party created from a converted CRM lead. */
  @IsString()
  @IsOptional()
  CRM_PARTY_CODE_PREFIX = 'CRM-';

  /** When loan and deposit interest is accrued and posted (cron, server time). */
  @IsString()
  @IsOptional()
  LOANS_ACCRUAL_CRON = '0 4 1 * *';

  // A missing secret falls back to a dev-only value with a logged warning;
  // in production that fallback would silently sign every session, so the
  // process refuses to start instead.
  @ValidateIf((env: EnvSchema) => env.NODE_ENV === 'production')
  @IsString()
  @MinLength(32, {
    message:
      'JWT_SECRET must be set to a value of at least 32 characters in production',
  })
  JWT_SECRET?: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  ACCESS_TOKEN_TTL_SECONDS = 900;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  REFRESH_TOKEN_TTL_DAYS = 30;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  INVITE_PASSWORD_ATTEMPTS = 5;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  INVITE_PASSWORD_WINDOW_SECONDS = 900;

  @IsString()
  @IsOptional()
  TENANT_BASE_DOMAIN?: string;

  @ValidateIf(
    (env: EnvSchema) =>
      env.NODE_ENV === 'production' || env.WEB_URL !== undefined,
  )
  @IsUrl(
    { require_tld: false, require_protocol: true },
    { message: 'WEB_URL must be a full URL and is required in production' },
  )
  WEB_URL?: string;

  @IsIn(['true', 'false'])
  @IsOptional()
  API_DOCS_ENABLED = 'false';

  @IsIn(['true', 'false'])
  @IsOptional()
  NESTLENS_ENABLED = 'true';

  @IsString()
  @IsOptional()
  APP_NAME = 'Boilerplate';

  @IsIn(['local', 's3'])
  @IsOptional()
  STORAGE_DRIVER = 'local';

  /** E-invoice and e-way bill provider. 'fake' is for development only. */
  @IsIn(['none', 'fake'])
  @IsOptional()
  GSP_DRIVER = 'none';

  @IsString()
  @IsOptional()
  STORAGE_LOCAL_PATH = 'uploads';

  @IsString()
  @IsOptional()
  S3_BUCKET = 'app-uploads';

  @IsString()
  @IsOptional()
  S3_ENDPOINT?: string;

  @IsString()
  @IsOptional()
  S3_REGION = 'us-east-1';

  @IsString()
  @IsOptional()
  S3_ACCESS_KEY?: string;

  @IsString()
  @IsOptional()
  S3_SECRET_KEY?: string;

  @IsIn(['true', 'false'])
  @IsOptional()
  S3_FORCE_PATH_STYLE?: string;

  @IsIn(['true', 'false'])
  @IsOptional()
  MINIO_ENABLED?: string;

  @IsIn(['true', 'false'])
  @IsOptional()
  OBSERVABILITY_ENABLED?: string;

  @IsIn(['true', 'false'])
  @IsOptional()
  AI_ENABLED?: string;

  @IsUrl({ require_tld: false, require_protocol: true })
  @IsOptional()
  AI_SERVICE_URL?: string;

  @ValidateIf((env: EnvSchema) => Boolean(env.OLLAMA_BASE_URL))
  @IsUrl({ require_tld: false, require_protocol: true })
  OLLAMA_BASE_URL?: string;

  @IsString()
  @IsOptional()
  OLLAMA_MODEL = 'qwen3:0.6b';

  @IsString()
  @IsOptional()
  LOG_LEVEL = 'info';

  @IsUrl({ require_tld: false, require_protocol: true })
  @IsOptional()
  LOKI_URL?: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @IsOptional()
  THROTTLE_LIMIT_OVERRIDE?: number;

  /** Visitor badge numbers, e.g. V-0001. Applied when a tenant issues its first badge. */
  @IsString()
  @MaxLength(16)
  VISITOR_BADGE_PREFIX: string = 'V-';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  VISITOR_BADGE_PADDING: number = 4;

  /**
   * How many reverse proxies sit in front of the API (nginx = 1). Request addresses, and so login throttling,
   * are only correct when this matches the deployment: 0 trusts no forwarded header.
   */
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(0)
  @IsOptional()
  TRUST_PROXY_HOPS?: number;
}

export function validateEnv(env: Record<string, unknown>): EnvSchema {
  const parsed = plainToInstance(EnvSchema, env, {
    enableImplicitConversion: false,
    exposeDefaultValues: true,
  });
  const errors = validateSync(parsed, {
    whitelist: false,
    forbidUnknownValues: false,
  });
  if (errors.length > 0) {
    const details = errors
      .map((err) => Object.values(err.constraints ?? {}).join('; '))
      .join('\n  - ');
    throw new Error(`Invalid environment configuration:\n  - ${details}`);
  }
  return parsed;
}

import { registerAs } from '@nestjs/config';

const int = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** Limits on supporting documents. Defaults are declared here, once. */
export const attachmentsConfig = registerAs('attachments', () => ({
  maxBytes: int('ATTACHMENT_MAX_BYTES', 5 * 1024 * 1024),
  maxPerRecord: int('ATTACHMENT_MAX_PER_RECORD', 10),
}));

export type AttachmentsConfig = ReturnType<typeof attachmentsConfig>;

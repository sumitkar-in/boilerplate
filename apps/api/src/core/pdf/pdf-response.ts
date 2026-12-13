import type { Response } from 'express';

/** A file name that is safe in a header and on any disk: letters, digits, dot, dash and underscore. */
export function safeFileName(
  name: string | undefined,
  fallback: string,
): string {
  const cleaned = (name ?? '')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 80);
  return `${cleaned || fallback}.pdf`;
}

/** Sends a rendered PDF as a download. Never cached: it holds one tenant's data. */
export function sendPdf(res: Response, bytes: Buffer, fileName: string): void {
  res
    .status(200)
    .set({
      'Content-Type': 'application/pdf',
      'Content-Length': String(bytes.length),
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    .end(bytes);
}

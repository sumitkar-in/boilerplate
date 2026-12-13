/** `#rrggbb` only: anything else would reach the file as a colour operator, so it falls back to the default. */
export function safeColor(
  value: string | null | undefined,
  fallback: string,
): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

/**
 * The logo the branding screen stores is a data URL of an image. Only PNG and JPEG are drawn (what the PDF
 * writer reads), and the bytes must start like that format, whatever the declared type says. Anything else,
 * and anything too large, is dropped: a document never fails for want of a logo, and never fetches one.
 */
export function logoFromDataUrl(
  url: string | null | undefined,
  maxBytes: number,
): Buffer | undefined {
  const m = /^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=]+)$/.exec(
    url ?? '',
  );
  if (!m) return undefined;
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length === 0 || bytes.length > maxBytes) return undefined;
  const png = bytes
    .subarray(0, 8)
    .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return (m[1] === 'png' && png) || (m[1] !== 'png' && jpg) ? bytes : undefined;
}

export interface CompanyLines {
  address?: string | null;
  city?: string | null;
  pinCode?: string | null;
  phone?: string | null;
  email?: string | null;
  gstNumber?: string | null;
  panNumber?: string | null;
  cin?: string | null;
}

/** The lines under the company name: where it is, how to reach it, and its tax numbers. Blank ones are skipped. */
export function brandLines(c: CompanyLines): string[] {
  const place = [c.address, [c.city, c.pinCode].filter(Boolean).join(' ')]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(', ');
  const contact = [c.phone && `Ph: ${c.phone}`, c.email]
    .filter(Boolean)
    .join('  ');
  const tax = [
    c.gstNumber && `GSTIN: ${c.gstNumber}`,
    c.panNumber && `PAN: ${c.panNumber}`,
    c.cin && `CIN: ${c.cin}`,
  ]
    .filter(Boolean)
    .join('  ');
  return [place, contact, tax].filter((l): l is string => !!l);
}

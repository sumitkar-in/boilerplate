import type { AttachmentMimeType } from '@boilerplate/contracts';

const SIGNATURES: ReadonlyArray<[AttachmentMimeType, number[]]> = [
  ['application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
];

/** The type the file's own first bytes declare. The client's content type and extension are not trusted. */
export function sniffAttachment(
  content: Uint8Array,
): AttachmentMimeType | undefined {
  return SIGNATURES.find(([, bytes]) =>
    bytes.every((b, i) => content[i] === b),
  )?.[0];
}

/** A display name without path parts or control characters. */
export function attachmentName(original: string): string {
  const base = original.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return clean.slice(-255) || 'attachment';
}

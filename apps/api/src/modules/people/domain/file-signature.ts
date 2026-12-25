/** Whether the bytes start like the type the client claimed; the claimed type alone is not trusted. */
export function matchesSignature(mimeType: string, bytes: Buffer): boolean {
  const starts = (hex: string, offset = 0) =>
    bytes.subarray(offset, offset + hex.length / 2).toString('hex') === hex;
  switch (mimeType) {
    case 'application/pdf':
      return starts('255044462d');
    case 'image/jpeg':
      return starts('ffd8ff');
    case 'image/png':
      return starts('89504e470d0a1a0a');
    case 'image/webp':
      return starts('52494646') && starts('57454250', 8);
    default:
      return false;
  }
}

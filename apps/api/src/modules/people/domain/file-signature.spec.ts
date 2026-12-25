import { matchesSignature } from './file-signature';

describe('matchesSignature', () => {
  it('accepts the claimed type only when the bytes agree', () => {
    const pdf = Buffer.from('%PDF-1.7');
    expect(matchesSignature('application/pdf', pdf)).toBe(true);
    expect(matchesSignature('image/png', pdf)).toBe(false);
    expect(matchesSignature('text/html', pdf)).toBe(false);
  });
});

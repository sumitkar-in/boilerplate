import { attachmentName, sniffAttachment } from './attachment';

describe('attachment rules', () => {
  it('reads the type from the content', () => {
    expect(sniffAttachment(Buffer.from('%PDF-1.7\n'))).toBe('application/pdf');
    expect(sniffAttachment(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'image/jpeg',
    );
    expect(sniffAttachment(Buffer.from('<html><script>'))).toBeUndefined();
    expect(sniffAttachment(Buffer.from('%PD'))).toBeUndefined();
  });

  it('keeps only the file name', () => {
    expect(attachmentName('../../etc/passwd')).toBe('passwd');
    expect(attachmentName('a\r\nb.pdf')).toBe('ab.pdf');
    expect(attachmentName('dir/')).toBe('attachment');
  });
});

/** Minor units as a plain decimal in the currency's own number of places, for files and printers. */
export function majorText(minor: string, currency: string): string {
  const digits = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  }).resolvedOptions().maximumFractionDigits!;
  const negative = minor.startsWith('-');
  const text = minor.replace('-', '').padStart(digits + 1, '0');
  const whole = text.slice(0, text.length - digits);
  const part = digits ? `.${text.slice(-digits)}` : '';
  return `${negative ? '-' : ''}${whole}${part}`;
}

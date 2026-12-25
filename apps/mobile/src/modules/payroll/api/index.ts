import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_URL, apiFetch, getAccessToken, getTenantSlug } from '../../../core/api-client';

export type MyPayslip = { runId: string; month: string; currency: string; netMinor: string };

export const myPayslips = () => apiFetch<MyPayslip[]>('/payroll/me/payslips');

/** Downloads to the cache, hands the file to the share sheet, then removes it. */
export async function openPayslip(row: MyPayslip) {
  // Refreshes an expired session first: the file download below does not retry.
  await myPayslips();
  const target = new File(Paths.cache, `payslip-${row.month}.pdf`);
  const file = await File.downloadFileAsync(`${API_URL}/payroll/me/payslips/${row.runId}/pdf`, target, {
    headers: { Authorization: `Bearer ${getAccessToken()}`, 'x-tenant-id': getTenantSlug() ?? '' },
    idempotent: true,
  });
  try {
    if (!(await Sharing.isAvailableAsync())) throw new Error('This device cannot open the file');
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf' });
  } finally {
    file.delete();
  }
}

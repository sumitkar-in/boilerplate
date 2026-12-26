import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { clearPayslipCache, PAYSLIP_PREFIX } from '../../../core/payslip-cache';
import { API_URL, apiFetch, getAccessToken, getTenantSlug } from '../../../core/api-client';

export type MyPayslip = { runId: string; month: string; currency: string; netMinor: string };

export const myPayslips = () => apiFetch<MyPayslip[]>('/payroll/me/payslips');

/**
 * Downloads to the cache and hands the file to the share sheet. The app chosen may read it after this returns, so it
 * is removed before the next download and at logout, not straight away.
 */
export async function openPayslip(row: MyPayslip) {
  // Refreshes an expired session first: the file download below does not retry.
  await myPayslips();
  clearPayslipCache();
  const target = new File(Paths.cache, `${PAYSLIP_PREFIX}${row.month}.pdf`);
  const file = await File.downloadFileAsync(`${API_URL}/payroll/me/payslips/${row.runId}/pdf`, target, {
    headers: { Authorization: `Bearer ${getAccessToken()}`, 'x-tenant-id': getTenantSlug() ?? '' },
    idempotent: true,
  });
  if (!(await Sharing.isAvailableAsync())) throw new Error('This device cannot open the file');
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf' });
}

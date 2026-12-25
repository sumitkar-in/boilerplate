import { File, Paths } from 'expo-file-system';

export const PAYSLIP_PREFIX = 'payslip-';

/** Removes payslips left in the cache. Never fails a download or a logout. */
export function clearPayslipCache(): void {
  try {
    for (const entry of Paths.cache.list()) {
      if (entry instanceof File && entry.name.startsWith(PAYSLIP_PREFIX)) entry.delete();
    }
  } catch (error) {
    console.warn('Could not clear cached payslips', error);
  }
}

/** The number of the unit or batch a printed line sold: "IMEI a / b", "S/N x" or "Batch y". */
export function unitText(line: {
  tracking?: string;
  lotNo?: string | null;
  imei2?: string | null;
}): string {
  if (!line.lotNo) return '';
  const label =
    line.tracking === 'imei'
      ? 'IMEI'
      : line.tracking === 'serial'
        ? 'S/N'
        : 'Batch';
  return `${label} ${[line.lotNo, line.imei2].filter(Boolean).join(' / ')}`;
}

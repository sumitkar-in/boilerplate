/** Quotes a cell; text a spreadsheet would run as a formula is kept as text. */
const cell = (value: string) => {
  const safe = /^[=+@\t\r]|^-(?![\d.]*$)/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
};

export function downloadCsv(name: string, rows: string[][]) {
  const text = rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

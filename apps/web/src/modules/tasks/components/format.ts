/** Dates are calendar dates stored at UTC midnight, so they are shown in UTC to keep the same day everywhere. */
export function formatDate(value: string | null): string {
  if (!value) return "";
  return new Date(value).toLocaleDateString(undefined, { timeZone: "UTC" });
}

export const toDateInput = (value: string | null | undefined) =>
  value ? value.slice(0, 10) : "";

export const formatDateTime = (value: string) =>
  new Date(value).toLocaleString();

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** A project under its folder, so that a folder's projects read together. */
export const projectLabel = (p: { name: string; folder: string }) =>
  p.folder ? `${p.folder} / ${p.name}` : p.name;

/** Labels as typed, comma separated. */
export const toLabels = (text: string) =>
  text
    .split(",")
    .map((label) => label.trim())
    .filter(Boolean);

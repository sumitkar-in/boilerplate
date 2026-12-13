import { apiDownload } from "./api-client";

/**
 * Fetches a PDF made by the backend and opens it in a new tab (the browser viewer prints or saves it).
 * The tab opens at once, inside the click, so popup blockers allow it; it is closed again if the fetch fails.
 */
export async function openPdf(path: string): Promise<void> {
  const tab = window.open("", "_blank");
  try {
    const blob = await apiDownload(path);
    const url = URL.createObjectURL(
      new Blob([blob], { type: "application/pdf" }),
    );
    if (tab) tab.location.href = url;
    else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    tab?.close();
    throw e;
  }
}

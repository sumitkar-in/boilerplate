import { useTranslation } from "react-i18next";

/** Shown when the server could not be reached while restoring a saved session; the session itself is kept. */
export function ServiceUnavailable() {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-lg font-semibold">{t("session.unavailableTitle")}</h1>
      <p className="text-sm text-[var(--text-muted)]">
        {t("session.unavailableBody")}
      </p>
      <button
        type="button"
        className="rounded-md border px-4 py-2 text-sm"
        onClick={() => window.location.reload()}
      >
        {t("session.retry")}
      </button>
    </main>
  );
}

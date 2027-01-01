import type { InboxNotification } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { INBOX_CHANGED, listInbox, markAllRead, markRead } from "./api";

const PAGE = 30;

export function InboxPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<InboxNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");

  const load = useCallback(async (offset: number) => {
    try {
      const page = await listInbox(PAGE, offset);
      setRows((shown) => (offset ? [...shown, ...page.rows] : page.rows));
      setTotal(page.total);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load(0));
  }, [load]);

  const read = async (work: Promise<void>) => {
    await work;
    window.dispatchEvent(new Event(INBOX_CHANGED));
    await load(0);
  };

  return (
    <section className="flex flex-col gap-3">
      <header className="flex max-md:flex-wrap items-center gap-3">
        <h1>{t("inbox.title")}</h1>
        <Link to="/notifications/preferences">{t("inbox.preferences")}</Link>
        <Button size="sm" variant="outline" onClick={() => void read(markAllRead())}>
          {t("inbox.readAll")}
        </Button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!error && !rows.length && <p>{t("inbox.empty")}</p>}
      {rows.map((item) => (
        <article key={item.id} className="card flex items-center gap-3">
          <Link
            to={item.link}
            className={`flex-1 ${item.readAt ? "" : "font-semibold"}`}
            onClick={() => void markRead(item.id).then(() => window.dispatchEvent(new Event(INBOX_CHANGED)))}
          >
            {item.title}
            <span className="block text-xs">
              {new Date(item.createdAt).toLocaleString()}
            </span>
          </Link>
          {!item.readAt && (
            <Button size="sm" variant="outline" onClick={() => void read(markRead(item.id))}>
              {t("inbox.markRead")}
            </Button>
          )}
        </article>
      ))}
      {rows.length < total && (
        <Button size="sm" variant="outline" onClick={() => void load(rows.length)}>
          {t("inbox.more")}
        </Button>
      )}
    </section>
  );
}

import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { INBOX_CHANGED, unreadCount } from "./api";

export function NotificationBell() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [state, setState] = useState({ unread: 0, pollSeconds: 0 });

  useEffect(() => {
    let live = true;
    const load = () =>
      unreadCount().then(
        (next) => live && setState(next),
        () => undefined,
      );
    void load();
    window.addEventListener(INBOX_CHANGED, load);
    const timer = state.pollSeconds
      ? window.setInterval(load, state.pollSeconds * 1000)
      : undefined;
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener(INBOX_CHANGED, load);
    };
  }, [pathname, state.pollSeconds]);

  return (
    <Link
      to="/notifications"
      className="flex items-center gap-1 p-2"
      aria-label={t("inbox.bell", { count: state.unread })}
    >
      <Bell size={18} aria-hidden="true" />
      {state.unread > 0 && <span className="badge">{state.unread}</span>}
    </Link>
  );
}

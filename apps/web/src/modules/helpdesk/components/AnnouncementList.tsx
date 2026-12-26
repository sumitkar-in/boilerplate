import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Button,
  Modal,
  useTenant,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { ServerListPage } from "../../../core/components/ServerListPage";
import { announcementPage, type Announcement } from "../api";
import { announcementColumns } from "../announcementColumns";

/** What HR has published for you. */
export function AnnouncementList() {
  const { t } = useTranslation();
  const { enabledFeatureKeys } = useTenant();
  const [open, setOpen] = useState<Announcement | null>(null);
  const load = useCallback(
    (q: ServerTableQuery) => announcementPage(true, q),
    [],
  );
  return (
    <>
      {/* Policies are published and accepted in Onboarding. */}
      {enabledFeatureKeys.has("onboarding") && (
        <p>
          <Link to="/onboarding/mine">{t("helpdesk.policies")}</Link>
        </p>
      )}
      <ServerListPage
        title={t("helpdesk.tabs.announcements")}
        emptyMessage={t("helpdesk.announcement.none")}
        searchPlaceholder={t("helpdesk.announcement.search")}
        loadFailed={t("helpdesk.failed")}
        load={load}
        columns={announcementColumns(t)}
        rowKey={(r) => r.id}
        actions={(row) => (
          <Button size="sm" onClick={() => setOpen(row)}>
            {t("helpdesk.open")}
          </Button>
        )}
      />
      {open && (
        <Modal isOpen title={open.title} onClose={() => setOpen(null)}>
          <p className="whitespace-pre-wrap">{open.body}</p>
        </Modal>
      )}
    </>
  );
}

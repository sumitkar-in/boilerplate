import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import {
  Button,
  useToast,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { ServerListPage } from "../../../core/components/ServerListPage";
import {
  announcementPage,
  removeAnnouncement,
  type Announcement,
} from "../api";
import { announcementColumns } from "../announcementColumns";
import { AnnouncementModal } from "./AnnouncementModal";

export function AnnouncementAdmin() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [editing, setEditing] = useState<Partial<Announcement> | null>(null);
  const [version, setVersion] = useState(0);
  const load = useCallback(
    (q: ServerTableQuery) => announcementPage(false, q),
    [],
  );
  const changed = () => setVersion((v) => v + 1);

  async function remove(id: string) {
    try {
      await removeAnnouncement(id);
      changed();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("helpdesk.failed"), "error");
    }
  }

  return (
    <>
      <ServerListPage
        key={version}
        title={t("helpdesk.tabs.publish")}
        emptyMessage={t("helpdesk.announcement.none")}
        searchPlaceholder={t("helpdesk.announcement.search")}
        loadFailed={t("helpdesk.failed")}
        load={load}
        columns={announcementColumns(t)}
        rowKey={(r) => r.id}
        toolbar={() => (
          <Button variant="primary" onClick={() => setEditing({})}>
            {t("helpdesk.announcement.new")}
          </Button>
        )}
        actions={(row) => (
          <span className="flex gap-2">
            <Button size="sm" onClick={() => setEditing(row)}>
              {t("helpdesk.announcement.edit")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("helpdesk.announcement.remove")}
              onClick={() => void remove(row.id)}
            >
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          </span>
        )}
      />
      {editing && (
        <AnnouncementModal
          row={editing}
          onClose={() => setEditing(null)}
          onDone={changed}
        />
      )}
    </>
  );
}

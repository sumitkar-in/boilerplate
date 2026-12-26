import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  Button,
  useAccess,
  useAsyncData,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { exitCounts, listExits, type Exit } from "../api/exits";
import { col } from "../components/col";
import { ExitDetail } from "../components/ExitDetail";
import { ExitSettingsButton } from "../components/ExitSettingsButton";
import { ListPage } from "../components/ListPage";
import { RecordExitModal } from "../components/RecordExitModal";

export function ExitsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<(() => unknown) | null>(null);
  const counts = useAsyncData(exitCounts, t("people.loadFailed"));
  const [version, setVersion] = useState(0);
  const load = useCallback((q: ServerTableQuery) => listExits(q), []);
  const columns = useMemo(
    () => [
      col("name", t("people.exits.employee"), (r: Exit) => r.employeeName),
      col("kind", t("people.exits.kind"), (r: Exit) =>
        t(`people.exits.kinds.${r.kind}`),
      ),
      col("last", t("people.exits.lastDay"), (r: Exit) => r.lastWorkingDay),
      col("status", t("people.profiles.status"), (r: Exit) =>
        t(`people.exits.statuses.${r.status}`),
      ),
    ],
    [t],
  );
  return (
    <>
      <ListPage<Exit>
        i18n="people.exits"
        load={load}
        version={version}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canConfigure && (
            <>
              <ExitSettingsButton />
              <Button
                variant="primary"
                size="sm"
                onClick={() => setAdding(() => reload)}
              >
                <Plus size={14} aria-hidden="true" />
                {t("people.exits.record")}
              </Button>
            </>
          )
        }
        actions={(row) => (
          <Button size="sm" variant="ghost" onClick={() => setOpen(row.id)}>
            {t("people.exits.open")}
          </Button>
        )}
      />
      {open && (
        <ExitDetail
          key={open}
          id={open}
          onChanged={() => {
            setVersion((v) => v + 1);
            void counts.reload();
          }}
        />
      )}
      <ul aria-label={t("people.exits.counts")}>
        {counts.data?.map((c) => (
          <li key={`${c.month}:${c.kind}`}>
            {c.month} · {t(`people.exits.kinds.${c.kind}`)}: {c.exits}
          </li>
        ))}
      </ul>
      {adding && (
        <RecordExitModal
          onClose={() => setAdding(null)}
          onDone={() => void adding()}
        />
      )}
    </>
  );
}

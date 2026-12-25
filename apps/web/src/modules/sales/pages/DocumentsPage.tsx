import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { Plus } from "lucide-react";
import {
  Button,
  MoneyDisplay,
  ServerListPage,
  useAccess,
  type AdvancedTableColumn,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import {
  SALES_DOCUMENT_KINDS,
  type SalesDocumentKind,
} from "@boilerplate/contracts";
import { listDocuments, type SalesDocument } from "../api";
import { DocumentActions } from "../components/DocumentActions";
import { DocumentModals, type Open } from "../components/DocumentModals";
import { documentColumns } from "../components/documentColumns";

export function DocumentsPage() {
  const { kind } = useParams();
  const known = SALES_DOCUMENT_KINDS.find((k) => k === kind);
  // Keyed, so the list and any open dialog start afresh for another kind.
  return <Documents key={known} kind={known ?? "quotation"} />;
}

function Documents({ kind }: { kind: SalesDocumentKind }) {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const [open, setOpen] = useState<Open | null>(null);
  const load = useCallback(
    (q: ServerTableQuery) => listDocuments(kind, q),
    [kind],
  );
  const columns = useMemo<AdvancedTableColumn<SalesDocument>[]>(
    () =>
      documentColumns(t, (r) => (
        <MoneyDisplay minorUnits={r.totalMinor} currency={r.currency} />
      )),
    [t],
  );
  return (
    <>
      <ServerListPage<SalesDocument>
        title={t(`sales.tabs.${kind}`)}
        emptyMessage={t("sales.none")}
        searchPlaceholder={t("sales.search")}
        loadFailed={t("sales.failed")}
        load={load}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canWrite ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setOpen({ type: "edit", reload })}
            >
              <Plus size={14} aria-hidden="true" />
              {t(`sales.new.${kind}`)}
            </Button>
          ) : undefined
        }
        actions={(doc, reload) => (
          <DocumentActions
            doc={doc}
            reload={reload}
            onEdit={() => setOpen({ type: "edit", doc, reload })}
            onConvert={() => setOpen({ type: "convert", doc, reload })}
            onShare={() => setOpen({ type: "share", doc, reload })}
          />
        )}
      />
      {open && (
        <DocumentModals kind={kind} open={open} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

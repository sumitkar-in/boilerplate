import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAccess,
  useToast,
} from "@boilerplate/ui-common";
import {
  createParty,
  deleteParty,
  updateParty,
  type Party,
  type PartyInput,
} from "../api/receivables";
import {
  getPartyTaxProfile,
  putPartyTaxProfile,
  type SupplyType,
} from "../api/tax";
import { usePartyList } from "../components/receivables/usePartyList";
import { PartyDeleteConfirm } from "../components/receivables/PartyDeleteConfirm";
import { PartyToolbarActions } from "../components/receivables/PartyToolbarActions";
import { partyColumns } from "../components/receivables/partyColumns";
import { usePartyDialogs } from "../components/receivables/PartyDialogs";
import { PartyFormModal } from "../components/receivables/PartyFormModal";

/** Customers and vendors, each with its own sub-ledgers. Code and kind are fixed after creation. */
export function PartiesPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite, canConfigure } = useAccess();
  const {
    data,
    loading,
    reload,
    table,
    registrationType,
    changeRegistrationType,
  } = usePartyList();
  const [form, setForm] = useState<{
    party: Party | null;
    jurisdiction: string;
    supplyType: string;
  } | null>(null);
  const [removing, setRemoving] = useState<Party | null>(null);
  const pd = usePartyDialogs(canWrite);

  async function run(action: () => Promise<unknown>, okKey: string) {
    try {
      await action();
      showToast(t(okKey), "success");
      await reload();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.parties.failed"),
        "error",
      );
      return false;
    }
  }
  const save = (
    input: PartyInput,
    jurisdiction: string,
    supplyType: SupplyType,
  ) =>
    run(async () => {
      const saved = form?.party
        ? await updateParty(form.party.id, input)
        : await createParty(input);
      if (canConfigure && (jurisdiction || supplyType !== "regular")) {
        await putPartyTaxProfile(saved.id, {
          ...(jurisdiction && { jurisdictionCode: jurisdiction }),
          supplyType,
        });
      }
    }, "accounting.parties.saved");
  async function openEdit(party: Party) {
    const profile = canConfigure
      ? await getPartyTaxProfile(party.id).catch(() => null)
      : null;
    setForm({
      party,
      jurisdiction: profile?.jurisdictionCode ?? "",
      supplyType: profile?.supplyType ?? "regular",
    });
  }

  const columns = partyColumns(t, {
    onEdit: canWrite ? (party) => void openEdit(party) : undefined,
    ...pd.handlers,
    onDelete: canConfigure ? setRemoving : undefined,
  });

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.tabs.parties")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<Party>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.parties.empty")}
          searchPlaceholder={t("accounting.parties.search")}
          toolbarActions={
            <>
              <PartyToolbarActions
                query={{
                  search: table.query.search,
                  filters: table.query.filters,
                  registrationType,
                }}
                canImport={canWrite}
                registrationType={registrationType}
                onRegistrationType={changeRegistrationType}
                onImported={() => void reload()}
              />
              {canWrite && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    setForm({
                      party: null,
                      jurisdiction: "",
                      supplyType: "regular",
                    })
                  }
                >
                  <Plus size={14} aria-hidden="true" />
                  {t("accounting.parties.create")}
                </Button>
              )}
            </>
          }
          searchValue={table.search}
          onSearchChange={table.setSearch}
          sort={table.sort}
          onSortChange={table.onSortChange}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
      {form && (
        <PartyFormModal
          key={form.party?.id ?? "new"}
          party={form.party}
          jurisdiction={form.jurisdiction}
          supplyType={form.supplyType}
          canSetJurisdiction={canConfigure}
          onClose={() => setForm(null)}
          onSave={save}
        />
      )}
      {pd.dialogs}
      <PartyDeleteConfirm
        party={removing}
        onCancel={() => setRemoving(null)}
        onConfirm={(id) => {
          setRemoving(null);
          void run(() => deleteParty(id), "accounting.parties.deleted");
        }}
      />
    </section>
  );
}

import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  EmptyState,
  LeadBoard,
  SearchableSelect,
  useToast,
  type LeadItem,
} from "@boilerplate/ui-common";
import {
  dealsApi,
  getBoard,
  moveDeal,
  pipelinesApi,
  type Board,
  type Pipeline,
} from "../api";
import { DealFormModal } from "../components/DealFormModal";

/** Deal kanban for one pipeline; dropping a card calls the move endpoint and reloads the board. */
export function PipelinePage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [pipelineId, setPipelineId] = useState("");
  const [board, setBoard] = useState<Board | null>(null);
  const [dealOpen, setDealOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    pipelinesApi
      .list({ limit: 100 })
      .then((r) => {
        setPipelines(r.rows);
        setPipelineId((r.rows.find((p) => p.isDefault) ?? r.rows[0])?.id ?? "");
      })
      .catch((e: unknown) =>
        showToast(
          e instanceof Error ? e.message : t("crm.loadFailed"),
          "error",
        ),
      );
  }, [showToast, t]);

  const load = useCallback(async () => {
    if (!pipelineId) return;
    try {
      setBoard(await getBoard(pipelineId));
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.loadFailed"), "error");
    }
  }, [pipelineId, showToast, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  if (pipelines.length === 0) {
    return (
      <EmptyState
        className="card empty-state--spacious"
        title={t("crm.pipeline.emptyTitle")}
        description={t("crm.pipeline.emptySubtitle")}
      />
    );
  }

  const stages = board?.stages ?? [];
  const deals: LeadItem[] = stages.flatMap((s) =>
    s.deals.map((d) => ({
      id: d.id,
      name: d.title,
      stageId: s.id,
      stageLabel: s.name,
      valueMinor: d.amountMinor,
      currency: d.currency,
    })),
  );

  async function onMove(dealId: string, toStageId: string) {
    try {
      await moveDeal(dealId, toStageId);
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.saveFailed"), "error");
    }
  }

  async function onCreateDeal(input: Record<string, unknown>) {
    setSaving(true);
    try {
      await dealsApi.create(input);
      setDealOpen(false);
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.saveFailed"), "error");
    } finally {
      setSaving(false);
    }
  }

  const pipeline = pipelines.find((p) => p.id === pipelineId);

  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("crm.pipeline.title")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-64 [&_.ui-field]:mb-0!">
          <SearchableSelect
            className="toolbar-select"
            value={pipelineId}
            placeholder={t("crm.pipeline.select")}
            searchPlaceholder={t("crm.search")}
            options={pipelines.map((p) => ({ value: p.id, label: p.name }))}
            onValueChange={setPipelineId}
          />
        </div>
        {pipeline && stages.length > 0 && (
          <Button size="sm" variant="primary" onClick={() => setDealOpen(true)}>
            {t("crm.deals.create")}
          </Button>
        )}
      </div>
      <LeadBoard
        stages={stages.map((s) => ({ id: s.id, title: s.name }))}
        leads={deals}
        onMoveLead={(id, to) => void onMove(id, to)}
      />
      {pipeline && (
        <DealFormModal
          key={pipeline.id}
          isOpen={dealOpen}
          pipeline={pipeline}
          stages={stages}
          isSubmitting={saving}
          onClose={() => setDealOpen(false)}
          onSubmit={(i) => void onCreateDeal(i)}
        />
      )}
    </section>
  );
}

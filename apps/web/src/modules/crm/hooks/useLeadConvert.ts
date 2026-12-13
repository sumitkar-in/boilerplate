import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast, type LeadConvertPayload } from "@boilerplate/ui-common";
import { convertLead, getBoard, pipelinesApi, type Lead } from "../api";

const DEFAULT_CURRENCY = "INR";

/** Converts a lead; an opportunity lands in the first stage of the default pipeline. */
export function useLeadConvert(onDone: () => void) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [lead, setLead] = useState<Lead | null>(null);
  const [busy, setBusy] = useState(false);

  async function convert(payload: LeadConvertPayload) {
    if (!lead) return;
    setBusy(true);
    try {
      let deal;
      if (payload.createOpportunity) {
        const pipelines = await pipelinesApi.list({ limit: 100 });
        const pipeline =
          pipelines.rows.find((p) => p.isDefault) ?? pipelines.rows[0];
        if (!pipeline) throw new Error(t("crm.noPipeline"));
        const stage = (await getBoard(pipeline.id)).stages[0];
        if (!stage) throw new Error(t("crm.noPipeline"));
        deal = {
          title: payload.opportunityName,
          pipelineId: pipeline.id,
          stageId: stage.id,
          amountMinor: payload.amountMinor || "0",
          currency: DEFAULT_CURRENCY,
        };
      }
      await convertLead(lead.id, {
        accountName: payload.accountName || undefined,
        deal,
      });
      showToast(t("crm.leads.converted"), "success");
      setLead(null);
      onDone();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.saveFailed"), "error");
    } finally {
      setBusy(false);
    }
  }

  return { lead, open: setLead, close: () => setLead(null), busy, convert };
}

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button, useToast } from "@boilerplate/ui-common";
import { draftAction, saveDraft } from "../../api/drafts";
import type { useVoucherEntry } from "./useVoucherEntry";

type Props = {
  f: ReturnType<typeof useVoucherEntry>;
  draftId?: string;
  needsApproval: boolean;
  disabled: boolean;
};

/** Save as a draft, or save and send for approval. Either way the draft is then shown in the drafts list. */
export function DraftButtons({ f, draftId, needsApproval, disabled }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function save(submit: boolean) {
    const problem = f.problem();
    if (problem) return showToast(t(problem), "error");
    setBusy(true);
    // Set only once the save has worked, so a failed save keeps the form and what was typed.
    let saved: string | undefined;
    try {
      const id = (await saveDraft(draftId ?? null, f.draft())).id;
      saved = id;
      if (submit) await draftAction(id, "submit");
      showToast(
        t(`accounting.drafts.done.${submit ? "submit" : "save"}`),
        "success",
      );
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
    // Once saved, carry on from the draft, so a second click cannot make another one.
    if (saved) navigate(`../drafts?id=${saved}`);
  }

  return (
    <>
      {needsApproval && (
        <Button
          variant="primary"
          disabled={disabled || busy}
          onClick={() => void save(true)}
        >
          {t("accounting.drafts.submit")}
        </Button>
      )}
      <Button
        variant="outline"
        disabled={disabled || busy}
        onClick={() => void save(false)}
      >
        {t("accounting.drafts.save")}
      </Button>
    </>
  );
}

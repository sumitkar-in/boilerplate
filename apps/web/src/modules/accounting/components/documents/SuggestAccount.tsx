import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import { suggestExpense } from "../../api/expenseSuggestion";
import type { FormItem } from "./useDocumentForm";

/** For each described expense line, picks its account from the description. The user can change it. */
export function SuggestAccount({
  items,
  onChange,
}: {
  items: FormItem[];
  onChange: (items: FormItem[]) => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const described = items.filter((i) => (i.narration?.trim().length ?? 0) >= 3);
  const run = async (line: FormItem) => {
    setBusy(true);
    try {
      const { ledgerId } = await suggestExpense(line.narration!.trim());
      if (ledgerId)
        onChange(
          items.map((i) => (i.key === line.key ? { ...i, ledgerId } : i)),
        );
      else showToast(t("accounting.documents.noSuggestion"), "info");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  };
  if (!described.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {described.map((line) => (
        <Button
          key={line.key}
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void run(line)}
        >
          <Sparkles size={14} />{" "}
          {t("accounting.documents.suggestAccount", { line: line.narration })}
        </Button>
      ))}
    </div>
  );
}

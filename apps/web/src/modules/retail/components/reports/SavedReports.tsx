import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import {
  Button,
  Input,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { ReportSchedules } from "./ReportSchedules";
import {
  removeReport,
  saveReport,
  savedReports,
  type ReportDefinition,
} from "../../api/reports";

type Props = {
  definition: ReportDefinition;
  onOpen: (definition: ReportDefinition) => void;
};

/** Keeps the current set-up under a name and brings it back later. */
export function SavedReports({ definition, onOpen }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState("");
  const load = useCallback(() => savedReports(), []);
  const { data, reload } = useAsyncData(load, t("retail.failed"));

  const run = (work: () => Promise<unknown>) =>
    void work()
      .then(reload)
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("retail.failed"), "error"),
      );

  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3 [&_.ui-field]:mb-0 [&_.ui-field]:w-52">
      <Select
        label={t("retail.analytics.saved")}
        value={picked}
        options={[
          { value: "", label: "-" },
          ...(data ?? []).map((s) => ({ value: s.id, label: s.name })),
        ]}
        onChange={(e) => {
          setPicked(e.target.value);
          const found = data?.find((s) => s.id === e.target.value);
          if (found) onOpen(found.definition);
        }}
      />
      {picked && (
        <Button
          variant="outline"
          size="sm"
          aria-label={t("retail.analytics.remove")}
          onClick={() =>
            run(async () => {
              await removeReport(picked);
              setPicked("");
            })
          }
        >
          <Trash2 size={14} />
        </Button>
      )}
      <Input
        label={t("retail.analytics.saveAs")}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        disabled={!name.trim()}
        onClick={() =>
          run(async () => {
            await saveReport(name, definition);
            setName("");
          })
        }
      >
        {t("retail.analytics.save")}
      </Button>
      <ReportSchedules key={data?.length ?? 0} reportId={picked} />
    </div>
  );
}

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  useAsyncData,
} from "@boilerplate/ui-common";
import { listCycles, type Cycle } from "../api/reviews";
import { CycleForm } from "../components/CycleForm";
import { CycleReviews } from "../components/CycleReviews";
import { RatingSetup } from "../components/RatingSetup";
import { cycleColumns } from "../components/cycleColumns";

export function CyclesPage() {
  const { t } = useTranslation();
  const { data, loading, reload } = useAsyncData(
    listCycles,
    t("performance.failed"),
  );
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);
  const changed = () => {
    setVersion((v) => v + 1);
    void reload();
  };
  return (
    <>
      <AdvancedDataTable<Cycle>
        data={data ?? []}
        columns={cycleColumns(t, setOpen, changed)}
        rowKey={(c) => c.id}
        isLoading={loading}
        emptyMessage={t("performance.cycles.empty")}
        toolbarActions={
          <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
            <Plus size={14} aria-hidden="true" />
            {t("performance.cycles.add")}
          </Button>
        }
      />
      {open && (
        <CycleReviews
          key={`${open}:${version}`}
          cycleId={open}
          onChanged={() => void reload()}
        />
      )}
      <RatingSetup />
      {adding && (
        <CycleForm onClose={() => setAdding(false)} onDone={changed} />
      )}
    </>
  );
}

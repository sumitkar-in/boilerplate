import { useEffect, useState } from "react";
import {
  getCostCentreSettings,
  listAllCostCentres,
  type CostCentre,
} from "../../api/costCentres";
import type { Nature } from "../../api";
import { listCostTemplates, type CostTemplate } from "../../api/budgets";

/**
 * Active cost centres and the ledger natures that may carry one, for entry forms and report filters. A session
 * that may not read them simply gets none, so the forms look as before.
 */
export function useCostCentres() {
  const [centres, setCentres] = useState<CostCentre[]>([]);
  const [natures, setNatures] = useState<Nature[]>([]);
  useEffect(() => {
    let live = true;
    Promise.all([listAllCostCentres(), getCostCentreSettings()])
      .then(([rows, settings]) => {
        if (!live) return;
        setCentres(rows);
        setNatures(settings.natures);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const options = centres
    .filter((c) => c.isActive)
    .map((c) => ({ value: c.id, label: `${c.code} ${c.name}` }));
  return { centres, options, natures };
}

/** Saved percentage splits; none for a session that may not read them. */
export function useCostTemplates() {
  const [templates, setTemplates] = useState<CostTemplate[]>([]);
  useEffect(() => {
    let live = true;
    listCostTemplates()
      .then((rows) => live && setTemplates(rows))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return templates;
}

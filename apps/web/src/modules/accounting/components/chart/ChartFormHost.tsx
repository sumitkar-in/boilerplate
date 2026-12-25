import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import type { ChartLedger, ChartNode } from "../../api";
import {
  createGroup,
  createLedger,
  updateGroup,
  updateLedger,
  type GroupInput,
  type LedgerInput,
} from "../../api/setup";
import { flattenGroups } from "./groupOptions";
import { GroupFormModal } from "./GroupFormModal";
import { LedgerFormModal } from "./LedgerFormModal";

export type ChartForm =
  | { kind: "group"; id?: string; parentId?: string }
  | { kind: "ledger"; id?: string; groupId?: string; copyOf?: string };

type Props = {
  form: ChartForm;
  tree: ChartNode[];
  onClose: () => void;
  onSaved: () => void;
};

const findLedger = (nodes: ChartNode[], id: string): ChartLedger | null => {
  for (const g of nodes) {
    const hit =
      g.ledgers.find((l) => l.id === id) ?? findLedger(g.children, id);
    if (hit) return hit;
  }
  return null;
};

/** Opens the group or ledger form for the chart and saves it; the server's rules come back as a toast. */
export function ChartFormHost({ form, tree, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const groups = flattenGroups(tree);

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      showToast(t("accounting.chart.saved"), "success");
      onSaved();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.chart.saveFailed"),
        "error",
      );
      return false;
    }
  }

  if (form.kind === "group") {
    const group = form.id
      ? (groups.find((g) => g.id === form.id) ?? null)
      : null;
    return (
      <GroupFormModal
        key={form.id ?? "new-group"}
        group={group}
        parentId={form.parentId}
        groups={groups}
        onClose={onClose}
        onSave={(input: GroupInput) =>
          run(() =>
            form.id ? updateGroup(form.id, input) : createGroup(input),
          )
        }
      />
    );
  }
  const ledger = form.id ? findLedger(tree, form.id) : null;
  return (
    <LedgerFormModal
      key={form.id ?? form.copyOf ?? "new-ledger"}
      ledger={ledger}
      copyOf={form.copyOf ? findLedger(tree, form.copyOf) : null}
      groupId={form.groupId}
      groups={groups}
      onClose={onClose}
      onSave={(input: LedgerInput) =>
        run(() =>
          form.id ? updateLedger(form.id, input) : createLedger(input),
        )
      }
    />
  );
}

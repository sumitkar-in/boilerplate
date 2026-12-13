import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PARTY_CONTROL_KINDS } from "@boilerplate/contracts";
import {
  Button,
  Card,
  Input,
  SearchableSelect,
  useToast,
} from "@boilerplate/ui-common";
import {
  putPartyControl,
  type PartyControl,
  type SettingsMaps,
} from "../../api/settings";
import type { GroupOption } from "../chart/groupOptions";

type Props = {
  maps: SettingsMaps;
  groups: GroupOption[];
  canConfigure: boolean;
  onSaved: () => void;
};

/** Where each party's own ledger goes: the control group, and the template its code is built from. */
export function PartyControlCard({
  maps,
  groups,
  canConfigure,
  onSaved,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [draft, setDraft] = useState<PartyControl[]>(maps.partyControl);
  const [busy, setBusy] = useState(false);
  const patch = (kind: string, p: Partial<PartyControl>) =>
    setDraft((rows) => rows.map((r) => (r.kind === kind ? { ...r, ...p } : r)));

  async function save() {
    setBusy(true);
    try {
      await putPartyControl(draft);
      showToast(t("accounting.settings.saved"), "success");
      onSaved();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.settings.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t("accounting.settings.partyTitle")}>
      <div className="flex flex-col gap-3">
        <p className="ui-field__hint">{t("accounting.settings.partyHint")}</p>
        {PARTY_CONTROL_KINDS.map((kind) => {
          const row = draft.find((r) => r.kind === kind);
          if (!row) return null;
          return (
            <div key={kind} className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SearchableSelect
                label={t(`accounting.settings.kinds.${kind}`)}
                value={row.controlGroupId}
                disabled={!canConfigure}
                options={groups
                  .filter((g) => g.nature === maps.partyNatures[kind])
                  .map((g) => ({ value: g.id, label: g.name }))}
                searchPlaceholder={t("accounting.documents.search")}
                onValueChange={(id) => patch(kind, { controlGroupId: id })}
              />
              <Input
                label={t("accounting.settings.codeTemplate")}
                value={row.codeTemplate}
                disabled={!canConfigure}
                maxLength={32}
                onChange={(e) => patch(kind, { codeTemplate: e.target.value })}
              />
            </div>
          );
        })}
        <p className="ui-field__hint">
          {t("accounting.settings.templateHint")}
        </p>
        {canConfigure && (
          <div>
            <Button isLoading={busy} onClick={() => void save()}>
              {t("accounting.receivables.save")}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

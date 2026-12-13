import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  Checkbox,
  SearchableSelect,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { apiListMembers } from "../../../../core/api-client";
import {
  getUserBranches,
  replaceUserBranches,
  type Branch,
} from "../../api/branches";

/** The most members offered in the picker; a larger team is found by the search box of the picker. */
const MEMBER_PAGE = 100;

type Props = { branches: Branch[] };

/** Limit a user to some branches (ADR 0092). No branch ticked means the user may use every branch. */
export function BranchAccessCard({ branches }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [userId, setUserId] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const loadMembers = useCallback(
    () => apiListMembers({ status: "active", limit: MEMBER_PAGE }),
    [],
  );
  const { data: members } = useAsyncData(
    loadMembers,
    t("accounting.loadFailed"),
  );

  async function choose(id: string) {
    setUserId(id);
    setPicked(new Set());
    if (!id) return;
    try {
      const cur = await getUserBranches(id);
      setPicked(new Set(cur.branches.map((b) => b.id)));
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    }
  }
  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  async function save() {
    setBusy(true);
    try {
      await replaceUserBranches(userId, [...picked]);
      showToast(t("accounting.settings.saved"), "success");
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
    <Card title={t("accounting.settings.branchAccessTitle")}>
      <div className="flex flex-col gap-3">
        <p className="ui-field__hint">
          {t("accounting.settings.branchAccessHint")}
        </p>
        <SearchableSelect
          label={t("accounting.settings.branchAccessUser")}
          value={userId}
          options={[
            { value: "", label: t("accounting.settings.branchAccessPick") },
            ...(members?.rows ?? []).map((m) => ({
              value: m.userId,
              label: m.fullName ? `${m.fullName} (${m.email})` : m.email,
            })),
          ]}
          searchPlaceholder={t("accounting.documents.search")}
          onValueChange={(id) => void choose(id)}
        />
        {userId && (
          <>
            <div className="flex flex-wrap gap-4">
              {branches.map((b) => (
                <Checkbox
                  key={b.id}
                  label={`${b.code} ${b.name}`}
                  checked={picked.has(b.id)}
                  onChange={() => toggle(b.id)}
                />
              ))}
            </div>
            <div>
              <Button isLoading={busy} onClick={() => void save()}>
                {t("accounting.receivables.save")}
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

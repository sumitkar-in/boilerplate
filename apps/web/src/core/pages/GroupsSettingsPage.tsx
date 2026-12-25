import { USER_GROUP_NAME_LENGTH } from "@boilerplate/contracts";
import { Button, Input, Modal } from "@boilerplate/ui-common";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  apiCreateGroup,
  apiDeleteGroup,
  apiListGroupPeople,
  apiListGroups,
  apiSetGroupMembers,
  type GroupPerson,
  type UserGroup,
} from "../api-client";
import { GroupCard } from "./settings/GroupCard";

export function GroupsSettingsPage() {
  const { t } = useTranslation();
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [people, setPeople] = useState<GroupPerson[]>([]);
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState<UserGroup | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (work: () => Promise<unknown>) => {
      try {
        setError(null);
        await work();
        setGroups(await apiListGroups());
      } catch (err) {
        setError(err instanceof Error ? err.message : t("userGroups.failed"));
      }
    },
    [t],
  );

  useEffect(() => {
    void Promise.resolve().then(() =>
      run(async () => setPeople(await apiListGroupPeople())),
    );
  }, [run]);

  return (
    <section className="flex flex-col gap-4">
      <h1>{t("userGroups.title")}</h1>
      <p>{t("userGroups.hint")}</p>
      {error && <p role="alert">{error}</p>}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await apiCreateGroup(name.trim());
            setName("");
          });
        }}
      >
        <Input
          label={t("userGroups.name")}
          value={name}
          maxLength={USER_GROUP_NAME_LENGTH}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" disabled={!name.trim()}>
          <Plus size={14} aria-hidden="true" /> {t("userGroups.add")}
        </Button>
      </form>
      {groups.map((group) => (
        <GroupCard
          key={group.id}
          group={group}
          people={people}
          onMembers={(ids) => void run(() => apiSetGroupMembers(group.id, ids))}
          onRemove={() => setRemoving(group)}
        />
      ))}
      {removing && (
        <Modal
          isOpen
          title={t("userGroups.removeTitle", { name: removing.name })}
          onClose={() => setRemoving(null)}
        >
          <p>{t("userGroups.removeHint")}</p>
          <Button
            variant="danger"
            onClick={() => {
              void run(() => apiDeleteGroup(removing.id));
              setRemoving(null);
            }}
          >
            {t("userGroups.remove")}
          </Button>
        </Modal>
      )}
    </section>
  );
}

import { Button, MultiSelectList } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GroupPerson, UserGroup } from "../../api-client";

export function GroupCard({
  group,
  people,
  onMembers,
  onRemove,
}: {
  group: UserGroup;
  people: GroupPerson[];
  onMembers: (userIds: string[]) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="card flex flex-col gap-2" aria-label={group.name}>
      <div className="flex items-center justify-between gap-2">
        <h2>{group.name}</h2>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t("userGroups.remove")}
          onClick={onRemove}
        >
          <Trash2 size={14} aria-hidden="true" />
        </Button>
      </div>
      <MultiSelectList
        title={t("userGroups.members")}
        options={people.map((p) => ({
          id: p.userId,
          label: p.name || p.email,
        }))}
        selected={group.userIds}
        onChange={onMembers}
      />
    </section>
  );
}

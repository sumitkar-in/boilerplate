import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { Button, useAccess } from "@boilerplate/ui-common";

type Props = {
  title: string;
  rows: { id: string; text: string }[];
  onAdd: () => void;
  onRemove: (id: string) => void;
};

export function BackgroundList({ title, rows, onAdd, onRemove }: Props) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  return (
    <div className="mb-4">
      <h3>{title}</h3>
      {canConfigure && (
        <Button size="sm" onClick={onAdd}>
          {t("people.background.add")}
        </Button>
      )}
      <ul>
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-2">
            <span>{r.text}</span>
            {canConfigure && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("people.personal.remove")}
                onClick={() => onRemove(r.id)}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

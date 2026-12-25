import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { PERMISSION_CATALOG } from "@boilerplate/contracts";
import { Button, Checkbox, Input } from "@boilerplate/ui-common";
import type { NewApiKey } from "./apiKeys";

/** Name, expiry and permissions of a new key. */
export function ApiKeyForm({
  onCreate,
}: {
  onCreate: (key: NewApiKey) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [expires, setExpires] = useState("");
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const shown = PERMISSION_CATALOG.filter(
    (p) => p !== "*" && p.includes(filter.trim()),
  );
  const toggle = (p: string) =>
    setPicked((now) =>
      now.includes(p) ? now.filter((x) => x !== p) : [...now, p],
    );

  async function submit(event: FormEvent) {
    event.preventDefault();
    const created = await onCreate({
      name,
      permissions: picked,
      ...(expires && {
        expiresAt: new Date(`${expires}T23:59:59`).toISOString(),
      }),
    });
    if (!created) return;
    setName("");
    setExpires("");
    setPicked([]);
  }

  return (
    <form onSubmit={(e) => void submit(e)}>
      <Input
        label={t("apiKeys.name")}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        type="date"
        label={t("apiKeys.expires")}
        value={expires}
        onChange={(e) => setExpires(e.target.value)}
      />
      <Input
        label={t("apiKeys.filter")}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <div className="feature-grid max-h-64 overflow-y-auto">
        {shown.map((p) => (
          <Checkbox
            key={p}
            label={p}
            className="feature-checkbox"
            checked={picked.includes(p)}
            onChange={() => toggle(p)}
          />
        ))}
      </div>
      <Button
        variant="primary"
        type="submit"
        disabled={!name.trim() || picked.length === 0}
      >
        {t("apiKeys.create")}
      </Button>
    </form>
  );
}

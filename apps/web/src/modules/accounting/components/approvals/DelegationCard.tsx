import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  Input,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  createDelegation,
  listDelegations,
  revokeDelegation,
} from "../../api/delegations";

/** Hand your own approvals to a colleague for some days, and see who handed theirs to you. */
export function DelegationCard() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { data, reload } = useAsyncData(
    listDelegations,
    t("accounting.loadFailed"),
  );
  const [email, setEmail] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language);
  const open = (data ?? []).filter(
    (d) => !d.revokedAt && new Date(d.endsAt) > new Date(),
  );

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    }
  }
  // Whole days as the person sees them: from the first midnight to the end of the last day.
  const add = () =>
    run(() =>
      createDelegation({
        toEmail: email.trim(),
        startsAt: new Date(`${from}T00:00:00`).toISOString(),
        endsAt: new Date(`${to}T23:59:59`).toISOString(),
      }),
    );

  return (
    <Card title={t("accounting.delegation.title")}>
      <div className="ui-form ui-form--inline">
        <Input
          type="email"
          label={t("accounting.delegation.email")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          type="date"
          label={t("accounting.delegation.from")}
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          type="date"
          label={t("accounting.delegation.to")}
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
        <Button
          size="sm"
          disabled={!email || !from || !to}
          onClick={() => void add()}
        >
          {t("accounting.delegation.add")}
        </Button>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {open.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-2">
            {t(`accounting.delegation.${d.mine ? "given" : "received"}`, {
              who: d.mine ? d.toEmail : d.fromEmail,
              from: day(d.startsAt),
              to: day(d.endsAt),
            })}
            {d.mine && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void run(() => revokeDelegation(d.id))}
              >
                {t("accounting.delegation.end")}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

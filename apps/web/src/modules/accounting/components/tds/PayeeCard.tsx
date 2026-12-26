import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  MoneyDisplay,
  MoneyInput,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import { getPeriods } from "../../api";
import { listParties } from "../../api/documents";
import { listWithholdingSections } from "../../api/withholding";
import {
  addCertificate,
  getPan,
  listCertificates,
  setPan,
} from "../../api/withholdingReturns";
import { TextInput } from "./TextInput";
import { useRun } from "./useRun";

const BLANK = {
  sectionCode: "",
  reference: "",
  percent: "",
  validFrom: "",
  validTo: "",
  limitMinor: "",
};

/** A payee's PAN (shown masked) and lower-rate certificates. */
export function PayeeCard({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation();
  const run = useRun();
  const [partyId, setParty] = useState("");
  const [pan, setPanText] = useState("");
  const [masked, setMasked] = useState<string | null>(null);
  const [form, setForm] = useState(BLANK);
  const set = (key: keyof typeof BLANK) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const load = useCallback(
    async () => ({
      parties: (await listParties()).rows,
      sections: await listWithholdingSections(),
      certificates: await listCertificates(),
      currency: (await getPeriods()).baseCurrency,
    }),
    [],
  );
  const { data, reload } = useAsyncData(load, t("accounting.loadFailed"));

  function choose(id: string) {
    setParty(id);
    setPanText("");
    setMasked(null);
    if (id)
      void getPan(id)
        .then((r) => setMasked(r.masked))
        .catch(() => undefined);
  }
  async function savePan() {
    if (await run(() => setPan(partyId, pan))) choose(partyId);
  }
  async function saveCertificate() {
    const { percent, ...rest } = form;
    const ok = await run(() =>
      addCertificate({
        ...rest,
        partyId,
        rateBp: Math.round(Number(percent) * 100),
      }),
    );
    if (ok) {
      setForm(BLANK);
      await reload();
    }
  }
  const codes = [...new Set(data?.sections.map((s) => s.code))];

  return (
    <Card title={t("accounting.tdsReturns.payees")}>
      <div className="flex flex-col gap-3 text-sm">
        <ul>
          {data?.certificates.map((c) => (
            <li key={c.id}>
              {c.party} · {c.sectionCode} · {c.reference} · {c.rateBp / 100}% ·{" "}
              {c.validFrom} – {c.validTo} ·{" "}
              <MoneyDisplay minorUnits={c.limitMinor} currency={c.currency} />
            </li>
          ))}
        </ul>
        {canEdit && data?.currency && (
          <>
            <Select
              label={t("accounting.tdsReturns.payee")}
              value={partyId}
              options={[
                { value: "", label: t("accounting.budgets.all") },
                ...data.parties.map((p) => ({ value: p.id, label: p.name })),
              ]}
              onChange={(e) => choose(e.target.value)}
            />
            {partyId && (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <TextInput
                    label={`PAN ${masked ?? ""}`}
                    value={pan}
                    maxLength={10}
                    onChange={setPanText}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pan.length !== 10}
                    onClick={() => void savePan()}
                  >
                    {t("accounting.tdsReturns.savePan")}
                  </Button>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <Select
                    label={t("accounting.tdsReturns.section")}
                    value={form.sectionCode}
                    options={[
                      { value: "", label: t("accounting.budgets.all") },
                      ...codes.map((c) => ({ value: c, label: c })),
                    ]}
                    onChange={(e) => set("sectionCode")(e.target.value)}
                  />
                  <TextInput
                    label={t("accounting.tdsReturns.reference")}
                    value={form.reference}
                    maxLength={64}
                    onChange={set("reference")}
                  />
                  <TextInput
                    label={t("accounting.tdsReturns.rate")}
                    type="number"
                    value={form.percent}
                    onChange={set("percent")}
                  />
                  <TextInput
                    label={t("accounting.tdsReturns.from")}
                    type="date"
                    value={form.validFrom}
                    onChange={set("validFrom")}
                  />
                  <TextInput
                    label={t("accounting.tdsReturns.to")}
                    type="date"
                    value={form.validTo}
                    onChange={set("validTo")}
                  />
                  <MoneyInput
                    label={t("accounting.tdsReturns.limit")}
                    currency={data.currency}
                    value={form.limitMinor}
                    onChange={set("limitMinor")}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={Object.values(form).some((v) => !v)}
                    onClick={() => void saveCertificate()}
                  >
                    {t("accounting.tdsReturns.addCertificate")}
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

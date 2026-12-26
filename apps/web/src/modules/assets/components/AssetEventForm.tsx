import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyInput,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  addAssetEvent,
  allEmployees,
  allLedgers,
  allZones,
  type Asset,
  type AssetEvent,
} from "../api/assets";
import { today } from "./money";
import { useAct } from "./useAct";

const KINDS = ["maintenance", "transfer", "impairment"] as const;
const BLANK = {
  note: "",
  amountMinor: "",
  zoneId: "",
  custodianEmployeeId: "",
  lossLedgerId: "",
};

/** Records a maintenance visit, a move within the branch, or an impairment. */
export function AssetEventForm({
  asset,
  onDone,
}: {
  asset: Asset;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const failed = t("assets.loadFailed");
  const [kind, setKind] = useState<AssetEvent["kind"]>("maintenance");
  const [date, setDate] = useState(today());
  const [f, setF] = useState(BLANK);
  const key = useRef(crypto.randomUUID());
  const zones = useAsyncData(allZones, failed).data ?? [];
  const people = useAsyncData(allEmployees, failed).data ?? [];
  const ledgers = useAsyncData(allLedgers, failed).data ?? [];
  const { saving, act } = useAct(onDone, () => {
    setF(BLANK);
    key.current = crypto.randomUUID();
  });
  const set = (name: keyof typeof BLANK) => (v: string) =>
    setF((now) => ({ ...now, [name]: v }));
  const none = { value: "", label: t("assets.none") };
  const picker = (
    name: "zoneId" | "custodianEmployeeId" | "lossLedgerId",
    options: { id: string; name: string }[],
  ) => (
    <Select
      label={t(`assets.history.${name}`)}
      value={f[name]}
      options={[none, ...options.map((o) => ({ value: o.id, label: o.name }))]}
      onChange={(e) => set(name)(e.target.value)}
    />
  );

  function submit() {
    const body = {
      date,
      note: f.note || undefined,
      ...(kind === "transfer"
        ? {
            zoneId: f.zoneId || undefined,
            custodianEmployeeId: f.custodianEmployeeId || undefined,
          }
        : { amountMinor: f.amountMinor || undefined }),
      ...(kind === "impairment"
        ? { lossLedgerId: f.lossLedgerId, idempotencyKey: key.current }
        : {}),
    };
    void act(
      () => addAssetEvent(asset.id, kind, body),
      t("assets.history.saved"),
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      <Select
        label={t("assets.history.record")}
        value={kind}
        options={KINDS.map((k) => ({
          value: k,
          label: t(`assets.history.kinds.${k}`),
        }))}
        onChange={(e) => setKind(e.target.value as AssetEvent["kind"])}
      />
      <Input
        type="date"
        label={t("assets.history.date")}
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      {kind === "transfer" && (
        <>
          {picker(
            "zoneId",
            zones.filter((z) => z.branchId === asset.branchId),
          )}
          {picker("custodianEmployeeId", people)}
        </>
      )}
      {kind !== "transfer" && (
        <MoneyInput
          label={t("assets.history.amount")}
          currency={asset.currency}
          value={f.amountMinor}
          onChange={set("amountMinor")}
        />
      )}
      {kind === "impairment" && picker("lossLedgerId", ledgers)}
      <Input
        label={t("assets.history.note")}
        value={f.note}
        maxLength={250}
        onChange={(e) => set("note")(e.target.value)}
      />
      <Button variant="primary" disabled={saving} onClick={submit}>
        {t("assets.history.add")}
      </Button>
    </div>
  );
}

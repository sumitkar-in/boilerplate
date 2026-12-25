import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Select,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  addAddress,
  assignGroup,
  listAddresses,
  listGroups,
  removeAddress,
  setProfileType,
} from "../api/customerExtras";
import { getStanding } from "../api/customers";

/** One customer's group and delivery addresses. */
export function CustomerSettings({ partyId }: { partyId: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const failed = t("retail.failed");
  const load = useCallback(
    async () => ({
      addresses: await listAddresses(partyId),
      groups: await listGroups(),
      standing: await getStanding(partyId),
    }),
    [partyId],
  );
  const { data, reload } = useAsyncData(load, failed);
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");

  const run = async (change: () => Promise<unknown>) => {
    try {
      await change();
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  };

  return (
    <section className="flex flex-col gap-2 [&_.ui-field]:mb-0!">
      <Select
        label={t("retail.customers.type")}
        value={data?.standing.profileType ?? ""}
        options={["", "individual", "business"].map((value) => ({
          value,
          disabled: !value,
          label: t(`retail.customers.types.${value || "unset"}`),
        }))}
        onChange={(e) =>
          void run(() => setProfileType(partyId, e.target.value))
        }
      />
      <Select
        label={t("retail.customers.group")}
        disabled={!canConfigure}
        value={data?.standing.groupId ?? ""}
        options={[
          { value: "", label: t("retail.customers.noGroup") },
          ...(data?.groups ?? []).map((g) => ({ value: g.id, label: g.name })),
        ]}
        onChange={(e) =>
          void run(() => assignGroup(partyId, e.target.value || null))
        }
      />
      <h3 className="text-sm font-semibold">
        {t("retail.customers.addresses")}
      </h3>
      {(data?.addresses ?? []).map((a) => (
        <div key={a.id} className="flex items-center justify-between gap-2">
          <span className="text-sm">
            {a.label}: {a.address}
          </span>
          {canConfigure && (
            <Button
              variant="ghost"
              onClick={() => void run(() => removeAddress(partyId, a.id))}
            >
              {t("retail.remove")}
            </Button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Input
          label={t("retail.customers.addressLabel")}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Input
          label={t("retail.customers.address")}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <Button
          variant="outline"
          disabled={!label.trim() || !address.trim()}
          onClick={() =>
            void run(async () => {
              await addAddress(partyId, { label, address });
              setLabel("");
              setAddress("");
            })
          }
        >
          {t("retail.customers.addAddress")}
        </Button>
      </div>
    </section>
  );
}

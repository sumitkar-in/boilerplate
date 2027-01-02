import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { useBranches } from "../../accounting";
import { useBaseCurrency } from "../components/useBaseCurrency";
import {
  listGroups,
  listPrices,
  removePrice,
  type Price,
} from "../api/customerExtras";
import { customerRefs, itemRefs } from "../api/refs";
import { moneyColumn, textColumn } from "../components/billColumns";
import { CustomerHistory } from "../components/CustomerHistory";
import { PriceCsv } from "../components/PriceCsv";
import { PriceModal } from "../components/PriceModal";

export function PricesPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const currency = useBaseCurrency();
  const failed = t("retail.failed");
  const { data: items } = useAsyncData(itemRefs, failed);
  const { data: customers } = useAsyncData(customerRefs, failed);
  const { data: groups } = useAsyncData(listGroups, failed);
  const { branches } = useBranches(true);
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);
  const changed = () => setVersion((v) => v + 1);

  const columns = useMemo(() => {
    const nameIn = (
      list: Array<{ id: string; name: string }> | null,
      id: string | null,
    ) => list?.find((x) => x.id === id)?.name ?? "";
    return [
      textColumn<Price>("item", t("retail.prices.item"), (r) =>
        nameIn(items, r.itemId),
      ),
      textColumn<Price>("buyer", t("retail.prices.buyer"), (r) =>
        r.partyId ? nameIn(customers, r.partyId) : nameIn(groups, r.groupId),
      ),
      textColumn<Price>("branch", t("retail.lists.branch"), (r) =>
        nameIn(branches, r.branchId),
      ),
      moneyColumn<Price>(
        "price",
        t("retail.prices.price"),
        (r) => r.priceMinor,
        (r) => r.currency,
      ),
      textColumn<Price>("from", t("retail.prices.from"), (r) => r.validFrom),
    ];
  }, [items, customers, groups, branches, t]);

  const remove = async (id: string) => {
    try {
      await removePrice(id);
      changed();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  };
  const shown = canConfigure
    ? [
        ...columns,
        {
          key: "actions",
          title: "",
          filterable: false,
          sortable: false,
          getValue: () => "",
          render: (r: Price) => (
            <Button variant="ghost" onClick={() => void remove(r.id)}>
              {t("retail.remove")}
            </Button>
          ),
        },
      ]
    : columns;

  return (
    <>
      <div className="flex flex-col gap-3 p-4">
        <div className="flex max-md:flex-wrap gap-2">
          {canConfigure && (
            <Button variant="primary" onClick={() => setAdding(true)}>
              {t("retail.prices.add")}
            </Button>
          )}
          <PriceCsv onImported={changed} />
        </div>
        <CustomerHistory<Price>
          // A new or removed price reads the list again.
          key={version}
          title={t("retail.prices.title")}
          load={listPrices}
          columns={shown}
          rowKey={(r) => r.id}
        />
      </div>
      {adding && (
        <PriceModal
          currency={currency}
          items={(items ?? []).map((i) => ({ value: i.id, label: i.name }))}
          buyers={[
            ...(groups ?? []).map((g) => ({
              value: `g:${g.id}`,
              label: `${t("retail.customers.group")}: ${g.name}`,
            })),
            ...(customers ?? []).map((c) => ({
              value: `c:${c.id}`,
              label: c.name,
            })),
          ]}
          onSaved={changed}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

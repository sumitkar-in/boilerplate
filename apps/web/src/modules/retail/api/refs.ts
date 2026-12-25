import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type ItemRef = {
  id: string;
  sku: string;
  name: string;
  barcode: string | null;
  isStocked: boolean;
  tracking?: string;
  hasExpiry?: boolean;
  purchasePriceMinor?: string | null;
  salePriceMinor?: string | null;
  taxCodeId?: string | null;
  priceIncludesTax?: boolean;
  categoryId?: string | null;
  isActive?: boolean;
};
export type Ref = {
  id: string;
  name: string;
  code?: string;
  kind?: string;
  ratePercent?: number | null;
};

/** Items that match what is typed at the counter: name, code or barcode, searched on the server. */
export const searchItems = (search: string) =>
  apiFetch<{ rows: ItemRef[] }>(
    `/inventory/items${buildQueryString({ search, limit: 12, offset: 0 })}`,
  ).then((p) => p.rows);

/** The server's largest page: pickers read the whole list once. */
const PICKER_PAGE = 500;
const all = (path: string) =>
  apiFetch<{ rows: Ref[] }>(
    `${path}${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((p) => p.rows);

export const itemRefs = () =>
  apiFetch<{ rows: ItemRef[] }>(
    `/inventory/items${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((p) => p.rows);
export const warehouseRefs = () => all("/inventory/warehouses");
export const categoryRefs = () =>
  all("/inventory/categories").catch(() => [] as Ref[]);
export const ledgerRefs = () => all("/accounting/ledgers");
export const vendorRefs = () =>
  all("/accounting/parties").then((p) =>
    p.filter((x) => x.kind !== "customer"),
  );
export const customerRefs = () =>
  all("/accounting/parties").then((p) => p.filter((x) => x.kind !== "vendor"));
export const createCustomer = (body: {
  name: string;
  phone?: string;
  email?: string;
  taxId?: string;
  profileType?: string;
}) =>
  apiFetch<Ref>("/accounting/parties", {
    method: "POST",
    body: {
      code: `C${Date.now().toString(36).toUpperCase()}`,
      name: body.name,
      kind: "customer",
      ...(body.profileType ? { profileType: body.profileType } : {}),
      ...(body.phone ? { phone: body.phone } : {}),
      ...(body.email ? { email: body.email } : {}),
      ...(body.taxId ? { taxId: body.taxId } : {}),
    },
  });
export const taxCodeRefs = () =>
  all("/accounting/tax-codes").catch(() => [] as Ref[]);

/** A serial, IMEI or batch a scan named, with where it is in stock. */
export type ScannedUnit = {
  lotId: string;
  lotNo: string;
  stock: Array<{ warehouseId: string; warehouse: string; quantity: string }>;
};

/** What a code names: a product by barcode or SKU, or one unit by serial or IMEI. */
export const lookupCode = (code: string) =>
  apiFetch<{ item: ItemRef | null; lot?: ScannedUnit }>(
    `/inventory/items/by-code?code=${encodeURIComponent(code)}`,
  );

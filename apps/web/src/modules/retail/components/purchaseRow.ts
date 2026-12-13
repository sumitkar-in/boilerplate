export type PurchaseRow = {
  itemId: string;
  quantity: string;
  unitCostMinor: string;
  taxCodeId: string;
};
export const blankRow = (): PurchaseRow => ({
  itemId: "",
  quantity: "1",
  unitCostMinor: "0",
  taxCodeId: "",
});

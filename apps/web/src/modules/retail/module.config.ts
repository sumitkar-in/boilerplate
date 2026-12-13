import type { ModuleConfig } from "@boilerplate/contracts";

// Read by core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "retail",
  label: "Retail",
  navLabel: "Retail",
  navLabelKey: "retail.title",
  icon: "Package",
  category: "Business",
  order: 35,
};

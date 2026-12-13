import type { ModuleConfig } from "@boilerplate/contracts";

// Read by core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "hrms",
  label: "HRMS",
  navLabel: "HRMS",
  navLabelKey: "hrms.title",
  icon: "Users",
  category: "Business",
  order: 37,
};

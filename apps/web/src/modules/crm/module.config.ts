import type { ModuleConfig } from "@boilerplate/contracts";

// Read by apps/web/src/core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "crm",
  label: "CRM",
  navLabel: "CRM",
  navLabelKey: "crm.title",
  icon: "Handshake",
  category: "Business",
  order: 10,
};

import type { ModuleConfig } from "@boilerplate/contracts";

// Read by core/module-loader.ts for the nav entry. `key` matches the backend feature.json.
export const moduleConfig: ModuleConfig = {
  key: "helpdesk",
  label: "Helpdesk",
  navLabel: "Helpdesk",
  navLabelKey: "helpdesk.title",
  icon: "LifeBuoy",
  category: "People",
  order: 9,
};

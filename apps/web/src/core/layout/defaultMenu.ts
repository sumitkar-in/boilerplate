import type { CustomMenuItem } from "@boilerplate/contracts";

/** Sidebar groups in the order they appear by default. A module names its group in module.config.ts. */
export const CATEGORY_ORDER = [
  "Core",
  "Business",
  "People",
  "Workspace",
  "Intelligence",
  "Modules",
  "Settings",
  "Platform",
] as const;

const rank = (category?: string): number => {
  const i = CATEGORY_ORDER.indexOf((category ?? "Modules") as never);
  return i === -1 ? CATEGORY_ORDER.indexOf("Modules") : i;
};

/** Stable default order: group by CATEGORY_ORDER (unknown groups sit with "Modules"), then module `order`. */
export function sortDefaultMenu<
  T extends { category?: string; order?: number },
>(items: T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        rank(a.item.category) - rank(b.item.category) ||
        (a.item.order ?? 1e6) - (b.item.order ?? 1e6) ||
        a.index - b.index,
    )
    .map(({ item }) => item);
}

export type ModuleMenuMeta = {
  key: string;
  label: string;
  category?: string;
  order?: number;
};

const SETTINGS_KEYS = [
  "tenant-settings",
  "settings.roles",
  "members",
  "settings.menu",
  "security",
];

/**
 * The default menu as an editable tree, for the Menu order page to start from: Dashboard on top, one folder per
 * module group in the default order, and the settings pages last. Matches what the sidebar shows with no saved order.
 */
export function buildDefaultTree(modules: ModuleMenuMeta[]): CustomMenuItem[] {
  const tree: CustomMenuItem[] = [{ id: "dashboard" }];
  const groups = new Map<string, ModuleMenuMeta[]>();
  for (const m of sortDefaultMenu(modules)) {
    const category = m.category ?? "Modules";
    groups.set(category, [...(groups.get(category) ?? []), m]);
  }
  for (const [category, items] of groups) {
    tree.push({
      id: `custom-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      label: category,
      children: items.map((m) => ({ id: m.key })),
    });
  }
  tree.push({
    id: "custom-settings",
    label: "Settings",
    children: SETTINGS_KEYS.map((id) => ({ id })),
  });
  return tree;
}

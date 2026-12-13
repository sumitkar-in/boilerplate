import { useEffect, useState } from "react";
import type { RouteObject } from "react-router-dom";
import { getEnabledModules } from "../module-loader";

export type ModuleNavItem = {
  key: string;
  navLabel: string;
  icon?: string;
  category?: string;
  order?: number;
};

type ModuleRoutesState = {
  routeObjects: RouteObject[];
  navItems: ModuleNavItem[];
  loading: boolean;
};

// Resolves the enabled modules' routes.tsx (and their re-exported
// module.config) — only ever calls .load() for keys present in
// enabledFeatureKeys, so a disabled module's bundle is never fetched.
// See: docs/multi-tenant-modular-boilerplate-architecture.md §11.1
export function useModuleRoutes(
  enabledFeatureKeys: Set<string>,
): ModuleRoutesState {
  const keysSignature = Array.from(enabledFeatureKeys).sort().join(",");
  const [state, setState] = useState<ModuleRoutesState>({
    routeObjects: [],
    navItems: [],
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;
    const modules = getEnabledModules(enabledFeatureKeys);
    // allSettled: one module that fails to load must not blank the whole nav.
    Promise.allSettled(modules.map((m) => m.load())).then((results) => {
      if (cancelled) return;
      const ok = results.flatMap((r, i) => {
        if (r.status === "fulfilled")
          return [{ key: modules[i].key, mod: r.value }];
        console.error(`Failed to load module "${modules[i].key}"`, r.reason);
        return [];
      });
      const routeObjects: RouteObject[] = ok.map(({ key, mod }) => ({
        path: key,
        children: mod.default,
      }));
      const navItems: ModuleNavItem[] = ok.flatMap(({ key, mod }) => {
        const { navLinks, navLabel, label, icon, category, order } =
          mod.moduleConfig;
        const item = { icon, category, order };
        // A module with several pages gets a sidebar group of its own, one link each.
        if (navLinks)
          return navLinks.map((link) => ({
            ...item,
            key: `${key}/${link.path}`,
            navLabel: link.label,
            category: navLabel ?? label,
          }));
        return [{ ...item, key, navLabel: navLabel ?? label }];
      });
      setState({ routeObjects, navItems, loading: false });
    });

    return () => {
      cancelled = true;
    };
    // keysSignature is the stable dependency — enabledFeatureKeys itself is a
    // new Set() instance on every TenantProvider re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keysSignature]);

  return state;
}

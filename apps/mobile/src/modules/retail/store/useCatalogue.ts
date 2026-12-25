import { useEffect, useState } from 'react';
import { useTenant } from '@boilerplate/ui-common';
import { listItems, listModes, myBranches, type Branch, type Item, type PaymentMode } from '../api';
import { load, save } from './storage';

type Catalogue = { items: Item[]; modes: PaymentMode[]; branches: Branch[]; restricted: boolean };
const EMPTY: Catalogue = { items: [], modes: [], branches: [], restricted: false };

/** Items and payment modes: the saved copy at once, refreshed whenever the server answers. */
export function useCatalogue() {
  const { tenantId, user } = useTenant();
  const key = `retail.catalogue.${tenantId}.${user?.userId}`;
  const [data, setData] = useState<Catalogue>(EMPTY);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let done = false;
    void load<Catalogue>(key, EMPTY).then(async (saved) => {
      if (done) return;
      setData({ ...EMPTY, ...saved });
      try {
        const [items, modes, mine] = await Promise.all([
          listItems(),
          listModes(),
          // Without the right to read branches there is nothing to choose.
          myBranches().catch(() => ({ branches: [], restricted: false })),
        ]);
        if (done) return;
        const fresh = { items, modes, ...mine };
        setData(fresh);
        setStale(false);
        await save(key, fresh);
      } catch {
        if (!done) setStale(true);
      }
    });
    return () => {
      done = true;
    };
  }, [key]);

  return { ...data, stale };
}

import { useEffect, useState } from 'react';
import { useTenant } from '@boilerplate/ui-common';
import { listItems, listModes, type Item, type PaymentMode } from '../api';
import { load, save } from './storage';

type Catalogue = { items: Item[]; modes: PaymentMode[] };

/** Items and payment modes: the saved copy at once, refreshed whenever the server answers. */
export function useCatalogue() {
  const { tenantId, user } = useTenant();
  const key = `retail.catalogue.${tenantId}.${user?.userId}`;
  const [data, setData] = useState<Catalogue>({ items: [], modes: [] });
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let done = false;
    void load<Catalogue>(key, { items: [], modes: [] }).then(async (saved) => {
      if (done) return;
      setData(saved);
      try {
        const [items, modes] = await Promise.all([listItems(), listModes()]);
        if (done) return;
        setData({ items, modes });
        setStale(false);
        await save(key, { items, modes });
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

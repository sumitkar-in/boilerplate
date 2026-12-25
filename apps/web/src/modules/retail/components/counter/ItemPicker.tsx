import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { SearchBar } from "@boilerplate/ui-common";
import { searchItems, type ItemRef } from "../../api/refs";

/** Wait this long after typing stops before searching. */
const SEARCH_DELAY_MS = 250;

/**
 * Search by name, code or barcode. Pressing Enter adds the first match, so a barcode scanner (which types the
 * code and presses Enter) fills the cart without touching the mouse.
 */
export function ItemPicker({
  onPick,
  onCode,
  stockedOnly = false,
}: {
  onPick: (item: ItemRef) => void;
  /** Exact barcode or SKU typed or scanned and followed by Enter. */
  onCode?: (code: string) => Promise<unknown>;
  stockedOnly?: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [found, setFound] = useState<ItemRef[]>([]);

  useEffect(() => {
    const query = text.trim();
    const timer = setTimeout(
      () => {
        if (!query) return setFound([]);
        searchItems(query)
          .then((rows) =>
            setFound(stockedOnly ? rows.filter((i) => i.isStocked) : rows),
          )
          .catch(() => setFound([]));
      },
      query ? SEARCH_DELAY_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [text, stockedOnly]);

  const pick = (item: ItemRef) => {
    onPick(item);
    setText("");
  };
  return (
    <div
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        const code = text.trim();
        if (onCode && code) {
          // A scanner's Enter arrives before the search does: ask for the exact code.
          if (found.length === 1) return pick(found[0]);
          setText("");
          void onCode(code);
        } else if (found[0]) pick(found[0]);
      }}
    >
      <SearchBar
        value={text}
        onChange={setText}
        placeholder={t("retail.counter.search")}
        ariaLabel={t("retail.counter.search")}
      />
      {found.length > 0 && (
        <ul className="mt-2 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          {found.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-2 text-start hover:bg-[var(--accent-bg)]"
                onClick={() => pick(i)}
              >
                <span>{i.name}</span>
                <span className="text-xs opacity-70">{i.sku}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

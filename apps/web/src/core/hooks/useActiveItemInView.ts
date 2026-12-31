import { useEffect, useRef } from "react";

/**
 * For a nav that becomes a horizontally scrolling strip on small screens: centres the active item in the
 * strip whenever `activeKey` changes. Only the strip's own scroll moves (never the page), and nothing
 * happens while the strip fits, as it does on desktop.
 */
export function useActiveItemInView<T extends HTMLElement>(activeKey: string, selector = '[aria-current="page"]') {
  const ref = useRef<T>(null);
  useEffect(() => {
    const strip = ref.current;
    const item = strip?.querySelector<HTMLElement>(selector);
    if (!strip || !item || strip.scrollWidth <= strip.clientWidth) return;
    const stripBox = strip.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    strip.scrollLeft += itemBox.left - stripBox.left - (stripBox.width - itemBox.width) / 2;
  }, [activeKey, selector]);
  return ref;
}

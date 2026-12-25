import type { CartLine } from "../components/counter/cart";

/** A slip for the customer while the bill has no number yet. Text only, never markup. */
export function printProvisional(
  title: string,
  cart: CartLine[],
  totalText: string,
) {
  const slip = window.open("", "_blank", "width=320,height=480");
  if (!slip) return false;
  const pre = slip.document.createElement("pre");
  pre.textContent = [
    title,
    new Date().toLocaleString(),
    "",
    ...cart.map((l) => `${l.name} x ${l.quantity}`),
    "",
    totalText,
  ].join("\n");
  slip.document.body.append(pre);
  slip.print();
  return true;
}

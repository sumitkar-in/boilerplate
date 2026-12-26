import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { Range } from "../api";

/** The dates and branch a link into a report asked for. */
export function useUrlRange(): Range {
  const [query] = useSearchParams();
  const [range] = useState<Range>(() => ({
    from: query.get("from") ?? undefined,
    to: query.get("to") ?? undefined,
    branchId: query.get("branchId") ?? undefined,
  }));
  return range;
}

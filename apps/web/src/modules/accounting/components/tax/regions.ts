import type { Region } from "../../api/tax";

/** "19 West Bengal (WB, Paschimbanga, PBG)": every name a user might type is in the label, so a search finds it. */
export const regionLabel = (r: Region) =>
  `${r.code} ${r.name} (${[r.abbreviation, ...r.aliases].join(", ")})`;

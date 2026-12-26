const trigrams = (text: string) => {
  const grams = new Set<string>();
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const padded = `  ${word} `;
    for (let i = 0; i + 3 <= padded.length; i += 1)
      grams.add(padded.slice(i, i + 3));
  }
  return grams;
};

/** Scores each title against one by the trigrams they share (Dice), 0 to 1, best first. */
export function rankBySimilarity<T extends { title: string }>(
  title: string,
  others: T[],
  atLeast: number,
) {
  const mine = trigrams(title);
  if (!mine.size) return [];
  return others
    .map((item) => {
      const theirs = trigrams(item.title);
      let shared = 0;
      for (const gram of theirs) if (mine.has(gram)) shared += 1;
      return { item, score: (2 * shared) / (mine.size + theirs.size || 1) };
    })
    .filter((r) => r.score >= atLeast)
    .sort((a, b) => b.score - a.score);
}

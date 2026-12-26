type Rated = { score: number };
type Weighted = { progress: number; weight: number };

const round = (n: number) => Math.round(n * 100) / 100;

/** The plain average of what was rated; nothing rated is no score. */
export function averageScore(ratings: readonly Rated[]): number | null {
  if (!ratings.length) return null;
  return round(ratings.reduce((sum, r) => sum + r.score, 0) / ratings.length);
}

/** Goal progress weighted by each goal's weight; when none is weighted they count the same. */
export function goalScore(goals: readonly Weighted[]): number | null {
  if (!goals.length) return null;
  const total = goals.reduce((sum, g) => sum + g.weight, 0);
  const weight = (g: Weighted) => (total ? g.weight : 1);
  return round(
    goals.reduce((sum, g) => sum + g.progress * weight(g), 0) /
      (total || goals.length),
  );
}

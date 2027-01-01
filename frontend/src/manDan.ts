export type MatchResult = 'win' | 'draw' | 'loss';

export function consecutiveLosingStreak(results: readonly MatchResult[]): number {
  let streak = 0;
  for (let index = results.length - 1; index >= 0; index--) {
    if (results[index] !== 'loss') break;
    streak++;
  }
  return streak;
}

export type Standing = { club: string; points: number };

export function secondFromBottomDelta(standings: readonly Standing[], club: string): { position: number; points: number; gapToSafe: number } | undefined {
  const ordered = [...standings].sort((a, b) => b.points - a.points || a.club.localeCompare(b.club));
  const index = ordered.findIndex((standing) => standing.club === club);
  if (index < 0 || ordered.length < 2) return undefined;
  const safetyLineIndex = Math.max(0, ordered.length - 3);
  return { position: index + 1, points: ordered[index]?.points ?? 0, gapToSafe: (ordered[index]?.points ?? 0) - (ordered[safetyLineIndex]?.points ?? 0) };
}

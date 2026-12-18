export type ReelFilterItem = { playerTag: string; tournamentStage: string };
export function filterReels<T extends ReelFilterItem>(items: T[], player: string, stage: string): T[] {
  return items.filter((item) => (player === 'all' || item.playerTag === player) && (stage === 'all' || item.tournamentStage === stage));
}

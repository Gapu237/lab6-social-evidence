import { describe, expect, it } from 'vitest';
import { consecutiveLosingStreak, secondFromBottomDelta } from './manDan';

describe('Man Dan FC simulated match helpers', () => {
  it('counts only the current consecutive losses', () => {
    expect(consecutiveLosingStreak([])).toBe(0);
    expect(consecutiveLosingStreak(['loss'])).toBe(1);
    expect(consecutiveLosingStreak(['win', 'loss', 'loss'])).toBe(2);
    expect(consecutiveLosingStreak(['loss', 'draw'])).toBe(0);
    expect(consecutiveLosingStreak(['loss', 'win'])).toBe(0);
  });

  it('reports the second-from-bottom position and points gap to the safety line', () => {
    const table = [{ club: 'A', points: 40 }, { club: 'B', points: 35 }, { club: 'C', points: 25 }, { club: 'Man Dan FC', points: 21 }, { club: 'E', points: 12 }];
    expect(secondFromBottomDelta(table, 'Man Dan FC')).toEqual({ position: 4, points: 21, gapToSafe: -4 });
    expect(secondFromBottomDelta(table, 'Unknown')).toBeUndefined();
    expect(secondFromBottomDelta([{ club: 'Only', points: 2 }], 'Only')).toBeUndefined();
  });
});

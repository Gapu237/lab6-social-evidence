import { describe, expect, it } from 'vitest';
import { filterReels } from './filterReels';

describe('filterReels', () => {
  const data = [{ _id: '1', playerTag: 'Himass', tournamentStage: 'Final' }, { _id: '2', playerTag: 'TanVuu', tournamentStage: 'Group' }];
  it('filters by player and stage without mutating input', () => {
    expect(filterReels(data, 'Himass', 'Final')).toEqual([data[0]]);
    expect(filterReels(data, 'all', 'Group')).toEqual([data[1]]);
    expect(data).toHaveLength(2);
  });
});

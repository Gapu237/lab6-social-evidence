import { describe, expect, it, vi } from 'vitest';
import { prependUnique, subscribeWithCleanup } from './socialFeed';

describe('social feed deltas', () => {
  it('adds a new post and ignores duplicate _id values', () => {
    const first = { _id: 'post-1', body: 'first' };
    const added = prependUnique([], first);
    expect(prependUnique(added, { _id: 'post-1', body: 'duplicate payload' })).toEqual([first]);
    expect(prependUnique(added, { _id: 'post-2', body: 'second' }).map((post) => post._id)).toEqual(['post-2', 'post-1']);
  });

  it('subscribes once for the listener lifetime and cleans up exactly once', () => {
    const unsubscribe = vi.fn(); const subscribe = vi.fn(() => unsubscribe); const handler = vi.fn();
    const stop = subscribeWithCleanup(subscribe, handler);
    expect(subscribe).toHaveBeenCalledTimes(1);
    stop(); stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});

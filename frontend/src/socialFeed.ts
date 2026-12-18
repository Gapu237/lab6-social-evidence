export type FeedDelta = { _id: string };
export const prependUnique = <T extends FeedDelta>(items: readonly T[], incoming: T): T[] => items.some((item) => item._id === incoming._id) ? [...items] : [incoming, ...items];

export function subscribeWithCleanup<T>(subscribe: (handler: (value: T) => void) => () => void, handler: (value: T) => void): () => void {
  const unsubscribe = subscribe(handler);
  let active = true;
  return () => { if (!active) return; active = false; unsubscribe(); };
}

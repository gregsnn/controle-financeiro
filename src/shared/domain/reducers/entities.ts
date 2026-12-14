/** Reducers genéricos de lista por id (puros). */

export function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((entry) => entry.id === item.id);
  if (index === -1) return [...list, item];
  const next = [...list];
  next[index] = item;
  return next;
}

export function upsertManyById<T extends { id: string }>(list: T[], items: T[]): T[] {
  return items.reduce(upsertById, list);
}

export function removeById<T extends { id: string }>(list: T[], ids: Iterable<string>): T[] {
  const set = new Set(ids);
  return list.filter((item) => !set.has(item.id));
}

export function patchItem<T extends { id: string }>(item: T, updates: Partial<T>): T {
  return { ...item, ...updates, id: item.id };
}

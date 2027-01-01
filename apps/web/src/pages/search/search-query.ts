/** The five filter keys in the address and the request (E06-D5), in UI order. */
export const FILTER_KEYS = [
  'category',
  'labRoomId',
  'hazard',
  'protectiveEquipment',
  'hazardLevel',
] as const;

export type FilterKey = (typeof FILTER_KEYS)[number];

/**
 * The search page's state as read from the address: `q` once and each filter as the list from
 * `getAll` (E06-D3, E06-D5). Values are not validated here, so a hand-written bad value reaches
 * the server (S06.2 AC6).
 */
export type SearchQueryState = {
  q?: string;
  category?: string[];
  labRoomId?: string[];
  hazard?: string[];
  protectiveEquipment?: string[];
  hazardLevel?: string[];
};

/** Reads `q` and the five repeated filters from the address into a query. */
export function readSearchQuery(params: URLSearchParams): SearchQueryState {
  const trimmed = (params.get('q') ?? '').trim();
  const query: SearchQueryState = { q: trimmed === '' ? undefined : trimmed };
  for (const key of FILTER_KEYS) {
    const values = params.getAll(key);
    if (values.length > 0) query[key] = values;
  }
  return query;
}

/** Writes a query back to address params: `q` with `set`, each filter value with `append`. */
export function writeSearchQuery(query: SearchQueryState): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q !== undefined) params.set('q', query.q);
  for (const key of FILTER_KEYS) {
    for (const value of query[key] ?? []) {
      params.append(key, value);
    }
  }
  return params;
}

/** How many of the five filters have at least one value (not how many boxes are ticked). */
export function activeFilterCount(query: SearchQueryState): number {
  return FILTER_KEYS.filter((key) => (query[key]?.length ?? 0) > 0).length;
}

/** Whether the address holds any active filter (panel open on load, "Clear all" shown). */
export function hasActiveFilters(query: SearchQueryState): boolean {
  return activeFilterCount(query) > 0;
}

/** Adds or removes one value of one filter; an empty list drops that key. */
export function toggleFilterValue(
  query: SearchQueryState,
  key: FilterKey,
  value: string,
  checked: boolean,
): SearchQueryState {
  const current = query[key] ?? [];
  const next = checked
    ? current.includes(value)
      ? current
      : [...current, value]
    : current.filter((item) => item !== value);
  return {
    ...query,
    [key]: next.length > 0 ? next : undefined,
  };
}

/** Drops every filter; keeps `q`. */
export function clearFilters(query: SearchQueryState): SearchQueryState {
  return { q: query.q };
}

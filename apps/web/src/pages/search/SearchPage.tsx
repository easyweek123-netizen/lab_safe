import type { InstrumentSearchResults } from '@labsafe/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useInstrumentSearch } from '../../api/instruments';
import { SearchFilters } from './SearchFilters';
import { SearchForm } from './SearchForm';
import { SearchResultRow } from './SearchResultRow';
import {
  hasActiveFilters,
  readSearchQuery,
  writeSearchQuery,
  type SearchQueryState,
} from './search-query';

/** The status text of loaded results (S06.1 AC4, S06.2): the count, or why there is none. */
function resultsText(results: InstrumentSearchResults, query: SearchQueryState): string {
  const count = results.items.length;
  if (count === 0) {
    return query.q === undefined && !hasActiveFilters(query)
      ? 'No safety pages yet.'
      : 'No safety pages match your search.';
  }
  return count === 1 ? '1 safety page' : `${count} safety pages`;
}

/** A stable ref callback: focuses the element once, when it is mounted. */
function focusOnMount(element: HTMLElement | null) {
  element?.focus();
}

// `/` (S06.1 / S06.2 "UI states"), for anyone: the search box, filters and the published pages
// that match. The address's `q` and repeated filters are the state (E06-D3, E06-D5): Enter,
// "Search", ticking a box and "Clear all" write with `replace`, so Back from a result restores
// the search from the cache. A filter change also applies the text in the box. One `status`
// region holds "Searching…", then the count or the empty text, so each search is announced
// without moving the focus (AC12 / S06.2 AC7); the `alert` replaces it only while there are no
// results to show, so a failed background refresh keeps them (E03-D7). An admin's delete from a
// row (S06.3) shows a second focused `status` for the outcome; it clears on the next search or
// filter change.
export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = readSearchQuery(searchParams);
  const text = query.q ?? '';
  const [draft, setDraft] = useState(text);
  const [seenText, setSeenText] = useState(text);
  if (text !== seenText) {
    setSeenText(text);
    setDraft(text);
  }
  const queryKey = searchParams.toString();
  const [deleteOutcome, setDeleteOutcome] = useState<{ message: string; key: number } | null>(null);
  const [outcomeQueryKey, setOutcomeQueryKey] = useState(queryKey);
  if (queryKey !== outcomeQueryKey) {
    setOutcomeQueryKey(queryKey);
    if (deleteOutcome !== null) {
      setDeleteOutcome(null);
    }
  }
  const { data, isError, isFetching, refetch } = useInstrumentSearch(query);

  function write(next: SearchQueryState) {
    setSearchParams(writeSearchQuery(next), { replace: true });
  }

  function search(next: string) {
    write({ ...query, q: next === '' ? undefined : next });
  }

  /** A filter change (or Clear all) also applies the box's current text (open question C). */
  function handleFilterQuery(next: SearchQueryState) {
    const trimmed = draft.trim();
    write({ ...next, q: trimmed === '' ? undefined : trimmed });
  }

  function reportDeleteOutcome(message: string) {
    setDeleteOutcome((prev) => ({ message, key: (prev?.key ?? 0) + 1 }));
  }

  const failed = !data && isError && !isFetching;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">LabSafe</h1>
      <SearchForm text={text} onDraftChange={setDraft} onSearch={search} />
      <SearchFilters query={query} onQueryChange={handleFilterQuery} />
      {deleteOutcome !== null && (
        <p
          key={deleteOutcome.key}
          role="status"
          ref={focusOnMount}
          tabIndex={-1}
          className="text-base break-words text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          {deleteOutcome.message}
        </p>
      )}
      {failed ? (
        <div className="space-y-3">
          <p role="alert" className="text-base text-slate-900">
            Couldn't load, try again.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-11 rounded bg-blue-700 px-5 py-2 text-base font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Retry
          </button>
        </div>
      ) : (
        <p role="status" className="text-base text-slate-700">
          {data ? resultsText(data, query) : 'Searching…'}
        </p>
      )}
      {data && data.items.length > 0 && (
        <ul aria-label="Search results" className="space-y-3">
          {data.items.map((result) => (
            <SearchResultRow
              key={result.slug}
              result={result}
              onDeleteOutcome={reportDeleteOutcome}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

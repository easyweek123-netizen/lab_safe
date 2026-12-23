import { CATEGORIES, HAZARD_LEVELS, HAZARD_TYPES, PROTECTIVE_EQUIPMENT } from '@labsafe/shared';
import { useId, useRef, useState } from 'react';
import { useMetaLists } from '../../api/meta';
import { FilterGroup } from './FilterGroup';
import {
  activeFilterCount,
  clearFilters,
  hasActiveFilters,
  toggleFilterValue,
  type FilterKey,
  type SearchQueryState,
} from './search-query';

type SearchFiltersProps = {
  /** The address's filters and text (E06-D3); ticked boxes are computed from this. */
  query: SearchQueryState;
  /**
   * Writes the next query with `replace`. A filter change should already include the box's draft
   * text (open question C); "Clear all" keeps `q` and drops every filter.
   */
  onQueryChange: (next: SearchQueryState) => void;
};

// The "Filters (n)" disclosure and its five checkbox groups (S06.2 AC1–AC3). Closed on load
// unless the address already holds a filter; "Clear all" is first and returns focus to the
// button. Lab rooms come from `useMetaLists` with their own loading and failure states.
export function SearchFilters({ query, onQueryChange }: SearchFiltersProps) {
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(() => hasActiveFilters(query));
  const lists = useMetaLists();
  const count = activeFilterCount(query);
  const buttonLabel = count > 0 ? `Filters (${count})` : 'Filters';
  const rooms = (lists.data?.labRooms ?? []).map((room) => ({
    value: room.id,
    label: `${room.name} (${room.code})`,
  }));
  const roomsLoading = lists.isPending || (lists.isError && lists.isFetching);
  const roomsFailed = lists.isError && !lists.isFetching;

  function toggle(key: FilterKey, value: string, checked: boolean) {
    onQueryChange(toggleFilterValue(query, key, value, checked));
  }

  function handleClearAll() {
    onQueryChange(clearFilters(query));
    buttonRef.current?.focus();
  }

  return (
    <div className="space-y-3">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className="min-h-11 rounded border border-slate-500 bg-white px-4 py-2 text-base font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        {buttonLabel}
      </button>
      {open && (
        <div id={panelId} className="space-y-4">
          {count > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="min-h-11 rounded border border-slate-500 bg-white px-4 py-2 text-base font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Clear all
            </button>
          )}
          <FilterGroup
            id="search-filter-category"
            legend="Category"
            options={CATEGORIES}
            selected={query.category ?? []}
            onToggle={(value, checked) => toggle('category', value, checked)}
          />
          <div className="space-y-2">
            {roomsLoading ? (
              <p role="status" className="text-base text-slate-700">
                Loading filters…
              </p>
            ) : roomsFailed ? (
              <div className="space-y-3">
                <p role="alert" className="text-base text-slate-900">
                  Couldn't load the filters, try again.
                </p>
                <button
                  type="button"
                  onClick={() => void lists.refetch()}
                  className="min-h-11 rounded bg-blue-700 px-5 py-2 text-base font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Retry
                </button>
              </div>
            ) : (
              <FilterGroup
                id="search-filter-labRoomId"
                legend="Lab room"
                options={rooms}
                selected={query.labRoomId ?? []}
                onToggle={(value, checked) => toggle('labRoomId', value, checked)}
              />
            )}
          </div>
          <FilterGroup
            id="search-filter-hazard"
            legend="Hazard type"
            options={HAZARD_TYPES}
            selected={query.hazard ?? []}
            onToggle={(value, checked) => toggle('hazard', value, checked)}
          />
          <FilterGroup
            id="search-filter-protectiveEquipment"
            legend="Protective equipment"
            options={PROTECTIVE_EQUIPMENT}
            selected={query.protectiveEquipment ?? []}
            onToggle={(value, checked) => toggle('protectiveEquipment', value, checked)}
          />
          <FilterGroup
            id="search-filter-hazardLevel"
            legend="Hazard level"
            options={HAZARD_LEVELS}
            selected={query.hazardLevel ?? []}
            onToggle={(value, checked) => toggle('hazardLevel', value, checked)}
          />
        </div>
      )}
    </div>
  );
}

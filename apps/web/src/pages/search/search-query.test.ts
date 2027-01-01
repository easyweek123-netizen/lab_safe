import { describe, expect, it } from 'vitest';
import {
  activeFilterCount,
  clearFilters,
  hasActiveFilters,
  readSearchQuery,
  toggleFilterValue,
  writeSearchQuery,
} from './search-query';

describe('search-query', () => {
  it('reads q trimmed and each filter with getAll, keeping empty and unknown values', () => {
    const params = new URLSearchParams(
      'q=  rotary  &category=HEATING_THERMAL&category=LAB&hazard=&hazardLevel=HIGH&hazardLevel=HIGH',
    );

    expect(readSearchQuery(params)).toEqual({
      q: 'rotary',
      category: ['HEATING_THERMAL', 'LAB'],
      hazard: [''],
      hazardLevel: ['HIGH', 'HIGH'],
    });
  });

  it('reads an empty address as no text and no filters', () => {
    expect(readSearchQuery(new URLSearchParams())).toEqual({ q: undefined });
    expect(readSearchQuery(new URLSearchParams('q=%20%20'))).toEqual({ q: undefined });
  });

  it('writes q once and each filter value with append (repeated keys)', () => {
    const params = writeSearchQuery({
      q: 'evaporator',
      category: ['HEATING_THERMAL', 'PRESSURE_VACUUM'],
      hazardLevel: ['MEDIUM', 'HIGH'],
    });

    expect(params.get('q')).toBe('evaporator');
    expect(params.getAll('category')).toEqual(['HEATING_THERMAL', 'PRESSURE_VACUUM']);
    expect(params.getAll('hazardLevel')).toEqual(['MEDIUM', 'HIGH']);
    expect(params.getAll('labRoomId')).toEqual([]);
    expect(params.toString()).toBe(
      'q=evaporator&category=HEATING_THERMAL&category=PRESSURE_VACUUM&hazardLevel=MEDIUM&hazardLevel=HIGH',
    );
  });

  it('round-trips read and write', () => {
    const original =
      'q=oven&labRoomId=0b6f8d2e-6a43-4c1b-9d2a-1f3e5a7c9b01&hazard=LASER&hazard=UV_RADIATION&protectiveEquipment=FACE_SHIELD';
    const written = writeSearchQuery(readSearchQuery(new URLSearchParams(original)));
    expect(written.toString()).toBe(original);
  });

  it('counts active filters, not values', () => {
    expect(activeFilterCount({})).toBe(0);
    expect(
      activeFilterCount({
        category: ['HEATING_THERMAL', 'PRESSURE_VACUUM'],
        hazardLevel: ['MEDIUM', 'HIGH'],
      }),
    ).toBe(2);
    expect(hasActiveFilters({ q: 'evaporator' })).toBe(false);
    expect(hasActiveFilters({ category: ['OTHER'] })).toBe(true);
  });

  it('toggles a value on and off and drops an empty filter', () => {
    const withOne = toggleFilterValue({}, 'category', 'HEATING_THERMAL', true);
    expect(withOne).toEqual({ category: ['HEATING_THERMAL'] });

    const withTwo = toggleFilterValue(withOne, 'category', 'PRESSURE_VACUUM', true);
    expect(withTwo).toEqual({ category: ['HEATING_THERMAL', 'PRESSURE_VACUUM'] });

    const again = toggleFilterValue(withTwo, 'category', 'HEATING_THERMAL', true);
    expect(again).toEqual({ category: ['HEATING_THERMAL', 'PRESSURE_VACUUM'] });

    const without = toggleFilterValue(withTwo, 'category', 'HEATING_THERMAL', false);
    expect(without).toEqual({ category: ['PRESSURE_VACUUM'] });

    expect(toggleFilterValue(without, 'category', 'PRESSURE_VACUUM', false)).toEqual({});
  });

  it('clearFilters keeps q and drops every filter', () => {
    expect(
      clearFilters({
        q: 'evaporator',
        category: ['HEATING_THERMAL'],
        hazardLevel: ['HIGH', 'MEDIUM'],
        hazard: ['LASER'],
      }),
    ).toEqual({ q: 'evaporator' });
  });
});

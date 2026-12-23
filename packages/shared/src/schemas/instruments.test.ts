import { describe, expect, it } from 'vitest';
import {
  DeletedInstrument,
  ErrorCode,
  FILTER_VALUES_MAX,
  InstrumentSearchQuery,
  InstrumentSearchResult,
  InstrumentSearchResults,
  InstrumentSlugParam,
  PublishedSafetyPage,
  SafetyPageDisplay,
  SEARCH_TEXT_MAX,
} from '../index';

const PHOTO_ID = '0b9a4c1e-5d2f-4f6a-9c3b-7e8d1a2b3c4d';
const ROOM_ID = '6f1e2d3c-4b5a-4968-8776-655443322110';
const AT = '2026-11-25T09:30:00.000Z';

const CONTENT = {
  name: 'Rotary evaporator',
  photoId: PHOTO_ID,
  manufacturer: null,
  model: null,
  category: 'SEPARATION_EVAPORATION',
  labRoomId: ROOM_ID,
  description: 'Removes solvents under reduced pressure.',
  responsibleName: 'Dr. Sara Lab',
  responsibleContact: '1234',
  hazardLevel: 'LOW',
  trainingRequired: false,
  trainingGivenBy: null,
  hazards: [],
  noSignificantHazards: true,
  pictograms: [],
  protectiveEquipment: [],
  standardLabAttireOnly: true,
  beforeUse: 'Check the glassware.',
  safeOperation: 'Rotate first.',
  doNot: 'Do NOT heat a closed system.',
  emergency: 'Stop and vent.',
  emergencyPhone: '112',
  emergencyEquipment: {
    EYEWASH: { kind: 'NOT_APPLICABLE' },
    SAFETY_SHOWER: { kind: 'NOT_APPLICABLE' },
    FIRE_EXTINGUISHER: { kind: 'LOCATION', location: 'By the door' },
    SPILL_KIT: { kind: 'NOT_APPLICABLE' },
    FIRST_AID_KIT: { kind: 'NOT_APPLICABLE' },
    EMERGENCY_STOP: { kind: 'NOT_APPLICABLE' },
  },
};

const LAB_ROOM = { id: ROOM_ID, code: 'LAB-1.02', name: 'Organic chemistry lab' };

describe('SafetyPageDisplay', () => {
  it('S04.1 AC4 parses a never-approved page with lastApproved null', () => {
    const display = { content: CONTENT, labRoom: LAB_ROOM, lastApproved: null };

    expect(SafetyPageDisplay.parse(display)).toEqual(display);
  });

  it('S04.1 AC4 parses an approved page with its approver', () => {
    const display = {
      content: CONTENT,
      labRoom: LAB_ROOM,
      lastApproved: { at: AT, approverName: 'Ada Admin' },
    };

    expect(SafetyPageDisplay.parse(display)).toEqual(display);
  });

  it('S04.1 AC4 refuses a missing labRoom', () => {
    expect(SafetyPageDisplay.safeParse({ content: CONTENT, lastApproved: null }).success).toBe(
      false,
    );
  });

  it('S04.1 AC4 refuses a missing lastApproved, because it is nullable, not optional', () => {
    expect(SafetyPageDisplay.safeParse({ content: CONTENT, labRoom: LAB_ROOM }).success).toBe(
      false,
    );
  });

  it('S04.1 AC4 refuses a bad approval date', () => {
    const display = {
      content: CONTENT,
      labRoom: LAB_ROOM,
      lastApproved: { at: '25 Nov 2026', approverName: 'Ada Admin' },
    };

    expect(SafetyPageDisplay.safeParse(display).success).toBe(false);
  });

  it('S04.1 AC4 refuses content that is not a valid page', () => {
    const display = {
      content: { ...CONTENT, category: 'TOASTER' },
      labRoom: LAB_ROOM,
      lastApproved: null,
    };

    expect(SafetyPageDisplay.safeParse(display).success).toBe(false);
  });
});

describe('InstrumentSlugParam', () => {
  it.each(['rotary-evaporator', 'rotary-evaporator-2', 'Any Text', 'x'.repeat(200)])(
    'S04.2 AC4 parses the slug %j',
    (slug) => {
      expect(InstrumentSlugParam.parse({ slug })).toEqual({ slug });
    },
  );

  it.each(['', 'x'.repeat(201)])('S04.2 AC4 refuses the slug %j', (slug) => {
    expect(InstrumentSlugParam.safeParse({ slug }).success).toBe(false);
  });
});

describe('PublishedSafetyPage', () => {
  const published = {
    slug: 'rotary-evaporator',
    page: {
      content: CONTENT,
      labRoom: LAB_ROOM,
      lastApproved: { at: AT, approverName: 'Ada Admin' },
    },
  };

  it('S04.2 AC4 parses a published page with its last approval', () => {
    expect(PublishedSafetyPage.parse(published)).toEqual(published);
  });

  it('S04.2 AC4 refuses a published page without lastApproved', () => {
    expect(
      PublishedSafetyPage.safeParse({
        ...published,
        page: { ...published.page, lastApproved: null },
      }).success,
    ).toBe(false);
    const pageWithout: Record<string, unknown> = { ...published.page };
    delete pageWithout.lastApproved;
    expect(PublishedSafetyPage.safeParse({ ...published, page: pageWithout }).success).toBe(false);
  });

  it('S04.2 AC4 refuses a missing or empty slug', () => {
    expect(PublishedSafetyPage.safeParse({ page: published.page }).success).toBe(false);
    expect(PublishedSafetyPage.safeParse({ ...published, slug: '' }).success).toBe(false);
  });

  it('S04.2 AC4 has no contributor, email, review note or version', () => {
    expect(Object.keys(PublishedSafetyPage.shape).sort()).toEqual(['page', 'slug']);
    expect(Object.keys(PublishedSafetyPage.shape.page.shape).sort()).toEqual(
      ['content', 'labRoom', 'lastApproved'].sort(),
    );
    const parsed = PublishedSafetyPage.parse({
      ...published,
      submittedBy: { id: ROOM_ID, name: 'Sara Lab', email: 'sara@lab.test' },
      reviewNote: 'Looks good',
      version: 2,
    });
    expect(parsed).toEqual(published);
  });
});

describe('review error codes', () => {
  it('S04.2 AC8 has ALREADY_REVIEWED and S04.2 AC9 has SUBMISSION_CHANGED', () => {
    expect(ErrorCode.parse('ALREADY_REVIEWED')).toBe('ALREADY_REVIEWED');
    expect(ErrorCode.parse('SUBMISSION_CHANGED')).toBe('SUBMISSION_CHANGED');
  });
});

describe('DeletedInstrument', () => {
  it('S05.3 AC3 parses the slug and the live name and nothing else', () => {
    const parsed = DeletedInstrument.parse({
      slug: 'rotary-evaporator',
      name: 'Rotary evaporator',
      id: PHOTO_ID,
    });

    expect(parsed).toEqual({ slug: 'rotary-evaporator', name: 'Rotary evaporator' });
  });

  it('S05.3 AC3 refuses an empty slug or name', () => {
    expect(DeletedInstrument.safeParse({ slug: '', name: 'Rotary evaporator' }).success).toBe(
      false,
    );
    expect(DeletedInstrument.safeParse({ slug: 'rotary-evaporator', name: '' }).success).toBe(
      false,
    );
  });
});

describe('InstrumentSearchQuery', () => {
  it('S06.1 AC2 trims the text', () => {
    expect(InstrumentSearchQuery.parse({ q: '  rotary  ' })).toEqual({ q: 'rotary' });
  });

  it('S06.1 AC2 keeps the text as typed, case and characters included', () => {
    expect(InstrumentSearchQuery.parse({ q: 'R-300 100%_\\' })).toEqual({ q: 'R-300 100%_\\' });
  });

  it.each(['', '   ', '\t \n'])('S06.1 AC2 treats the text %j as no text', (q) => {
    expect(InstrumentSearchQuery.parse({ q }).q).toBeUndefined();
  });

  it('S06.1 AC2 accepts no text at all', () => {
    expect(InstrumentSearchQuery.parse({}).q).toBeUndefined();
  });

  it('S06.1 AC11 accepts 200 characters, also with surrounding spaces, and refuses 201', () => {
    expect(SEARCH_TEXT_MAX).toBe(200);
    const max = 'a'.repeat(200);
    expect(InstrumentSearchQuery.parse({ q: max })).toEqual({ q: max });
    expect(InstrumentSearchQuery.parse({ q: `  ${max}  ` })).toEqual({ q: max });

    const result = InstrumentSearchQuery.safeParse({ q: 'a'.repeat(201) });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['q']]);
  });

  it('S06.1 AC11 refuses q given twice, which arrives as an array', () => {
    for (const q of [['oven', 'balance'], ['oven'], []]) {
      const result = InstrumentSearchQuery.safeParse({ q });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path)).toEqual([['q']]);
    }
  });

  it('S06.1 AC2 ignores other parameters', () => {
    expect(InstrumentSearchQuery.parse({ q: 'oven', page: '2' })).toEqual({ q: 'oven' });
  });

  it('S06.2 AC4 turns one filter value into a one-item list', () => {
    expect(InstrumentSearchQuery.parse({ category: 'HEATING_THERMAL' })).toEqual({
      category: ['HEATING_THERMAL'],
    });
    expect(InstrumentSearchQuery.parse({ hazard: 'LASER' })).toEqual({ hazard: ['LASER'] });
    expect(InstrumentSearchQuery.parse({ hazardLevel: 'HIGH' })).toEqual({
      hazardLevel: ['HIGH'],
    });
    expect(InstrumentSearchQuery.parse({ protectiveEquipment: 'FACE_SHIELD' })).toEqual({
      protectiveEquipment: ['FACE_SHIELD'],
    });
    expect(InstrumentSearchQuery.parse({ labRoomId: ROOM_ID })).toEqual({
      labRoomId: [ROOM_ID],
    });
  });

  it('S06.2 AC4 keeps two filter values and removes a duplicate', () => {
    expect(
      InstrumentSearchQuery.parse({
        category: ['HEATING_THERMAL', 'PRESSURE_VACUUM'],
      }),
    ).toEqual({ category: ['HEATING_THERMAL', 'PRESSURE_VACUUM'] });
    expect(InstrumentSearchQuery.parse({ hazardLevel: ['HIGH', 'HIGH', 'MEDIUM'] })).toEqual({
      hazardLevel: ['HIGH', 'MEDIUM'],
    });
  });

  it('S06.2 AC4 accepts every filter together with text', () => {
    expect(
      InstrumentSearchQuery.parse({
        q: 'evaporator',
        category: 'SEPARATION_EVAPORATION',
        labRoomId: ROOM_ID,
        hazard: ['LASER', 'UV_RADIATION'],
        protectiveEquipment: 'FACE_SHIELD',
        hazardLevel: ['MEDIUM', 'HIGH'],
      }),
    ).toEqual({
      q: 'evaporator',
      category: ['SEPARATION_EVAPORATION'],
      labRoomId: [ROOM_ID],
      hazard: ['LASER', 'UV_RADIATION'],
      protectiveEquipment: ['FACE_SHIELD'],
      hazardLevel: ['MEDIUM', 'HIGH'],
    });
  });

  it('S06.2 AC6 accepts FILTER_VALUES_MAX unique values and refuses one more', () => {
    expect(FILTER_VALUES_MAX).toBe(50);
    const atCap = Array.from(
      { length: FILTER_VALUES_MAX },
      (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    );
    expect(InstrumentSearchQuery.parse({ labRoomId: atCap }).labRoomId).toEqual(atCap);

    const overCap = [...atCap, '00000000-0000-4000-8000-000000000050'];
    const result = InstrumentSearchQuery.safeParse({ labRoomId: overCap });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((issue) => issue.path[0] === 'labRoomId')).toBe(true);
  });

  it.each([
    ['category', 'LAB'],
    ['category', ['HEATING_THERMAL', 'LAB']],
    ['hazard', 'laser'],
    ['hazardLevel', 'EXTREME'],
    ['protectiveEquipment', 'GLOVES'],
    ['labRoomId', 'not-a-uuid'],
    ['category', ''],
  ] as const)('S06.2 AC6 refuses %s=%j', (parameter, value) => {
    const result = InstrumentSearchQuery.safeParse({ [parameter]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((issue) => issue.path[0] === parameter)).toBe(true);
  });
});

describe('InstrumentSearchResults', () => {
  const item = {
    slug: 'rotary-evaporator',
    name: 'Rotary evaporator',
    photoId: PHOTO_ID,
    labRoom: LAB_ROOM,
    hazardLevel: 'MEDIUM',
  };

  it('S06.1 AC1 parses the five fields of a row and strips anything else', () => {
    expect(InstrumentSearchResults.parse({ items: [item] })).toEqual({ items: [item] });
    expect(Object.keys(InstrumentSearchResult.shape).sort()).toEqual(
      ['hazardLevel', 'labRoom', 'name', 'photoId', 'slug'].sort(),
    );
    expect(
      InstrumentSearchResult.parse({ ...item, manufacturer: 'Büchi', submittedBy: ROOM_ID }),
    ).toEqual(item);
  });

  it('S06.1 AC4 parses an empty list', () => {
    expect(InstrumentSearchResults.parse({ items: [] })).toEqual({ items: [] });
  });

  it('S06.1 AC1 refuses a row with a bad photo id or hazard level', () => {
    expect(InstrumentSearchResult.safeParse({ ...item, photoId: 'x' }).success).toBe(false);
    expect(InstrumentSearchResult.safeParse({ ...item, hazardLevel: 'EXTREME' }).success).toBe(
      false,
    );
  });
});

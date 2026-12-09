import { describe, expect, it } from 'vitest';
import {
  DELETION_REQUEST_STATUSES,
  DeletionRequest,
  DeletionRequestStatus,
  ErrorCode,
  LivePage,
  MySubmissions,
  REVISION_KINDS,
  REVISION_STATUSES,
  RevisionKind,
  RevisionStatus,
  Submission,
  SubmissionIdParam,
  SubmissionSummary,
} from '../index';

const ID = '0b9a4c1e-5d2f-4f6a-9c3b-7e8d1a2b3c4d';
const USER_ID = '6f1e2d3c-4b5a-4968-8776-655443322110';
const AT = '2026-11-24T09:30:00.000Z';

const CONTENT = {
  name: 'Rotary evaporator',
  photoId: ID,
  manufacturer: null,
  model: null,
  category: 'SEPARATION_EVAPORATION',
  labRoomId: USER_ID,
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

describe('revision kinds and statuses', () => {
  it('S03.1 AC13 lists the fixed kinds and statuses', () => {
    expect(REVISION_KINDS).toEqual(['NEW', 'UPDATE']);
    expect(REVISION_STATUSES).toEqual(['PENDING', 'APPROVED', 'REJECTED']);
    expect(RevisionKind.options).toEqual([...REVISION_KINDS]);
    expect(RevisionStatus.options).toEqual([...REVISION_STATUSES]);
  });
});

describe('Submission', () => {
  it('S03.1 AC13 parses a stored page with the same content schema', () => {
    const submission = {
      id: ID,
      kind: 'NEW',
      status: 'PENDING',
      submittedAt: AT,
      updatedAt: AT,
      submittedBy: { id: USER_ID, name: 'Sara Lab' },
      content: CONTENT,
      slug: null,
      reviewNote: null,
    };

    expect(Submission.parse(submission)).toEqual(submission);
  });

  it('S03.1 AC13 refuses a kind or status outside the lists', () => {
    const base = {
      id: ID,
      submittedAt: AT,
      updatedAt: AT,
      submittedBy: { id: USER_ID, name: 'Sara Lab' },
      content: CONTENT,
      slug: null,
      reviewNote: null,
    };

    expect(Submission.safeParse({ ...base, kind: 'COPY', status: 'PENDING' }).success).toBe(false);
    expect(Submission.safeParse({ ...base, kind: 'NEW', status: 'DRAFT' }).success).toBe(false);
  });
});

describe('MySubmissions', () => {
  it('S03.1 AC13 parses a list of summaries', () => {
    const summary = {
      id: ID,
      name: 'Rotary evaporator',
      kind: 'NEW',
      status: 'PENDING',
      submittedAt: AT,
      slug: null,
      reviewNote: null,
      livePage: null,
    };

    expect(SubmissionSummary.parse(summary)).toEqual(summary);
    expect(MySubmissions.parse({ submissions: [summary] })).toEqual({ submissions: [summary] });
    expect(MySubmissions.parse({ submissions: [] })).toEqual({ submissions: [] });
  });
});

describe('SubmissionIdParam', () => {
  it('S03.2 AC4 parses a uuid id', () => {
    expect(SubmissionIdParam.parse({ id: ID })).toEqual({ id: ID });
  });

  it.each(['not-a-uuid', '123', ''])('S03.2 AC4 refuses the malformed id %j', (id) => {
    expect(SubmissionIdParam.safeParse({ id }).success).toBe(false);
  });
});

describe('slug of an approved page', () => {
  const submission = {
    id: ID,
    kind: 'NEW',
    status: 'APPROVED',
    submittedAt: AT,
    updatedAt: AT,
    submittedBy: { id: USER_ID, name: 'Sara Lab' },
    content: CONTENT,
    slug: 'rotary-evaporator',
    reviewNote: null,
  };
  const summary = {
    id: ID,
    name: 'Rotary evaporator',
    kind: 'NEW',
    status: 'APPROVED',
    submittedAt: AT,
    slug: 'rotary-evaporator',
    reviewNote: null,
    livePage: null,
  };

  it('S04.2 AC10 parses an approved submission and summary with their slug', () => {
    expect(Submission.parse(submission)).toEqual(submission);
    expect(SubmissionSummary.parse(summary)).toEqual(summary);
    expect(MySubmissions.parse({ submissions: [summary] })).toEqual({ submissions: [summary] });
  });

  it('S04.2 AC10 refuses a missing slug, because it is nullable, not optional', () => {
    const withoutSlug: Record<string, unknown> = { ...submission };
    const summaryWithoutSlug: Record<string, unknown> = { ...summary };
    delete withoutSlug.slug;
    delete summaryWithoutSlug.slug;

    expect(Submission.safeParse(withoutSlug).success).toBe(false);
    expect(SubmissionSummary.safeParse(summaryWithoutSlug).success).toBe(false);
  });

  it('S04.2 AC10 refuses a slug that is not a string', () => {
    expect(Submission.safeParse({ ...submission, slug: 42 }).success).toBe(false);
    expect(SubmissionSummary.safeParse({ ...summary, slug: '' }).success).toBe(false);
  });
});

describe('reviewNote of a rejected page', () => {
  const NOTE = 'The photo is blurry;\nadd the waste step to Safe operation.';
  const submission = {
    id: ID,
    kind: 'NEW',
    status: 'REJECTED',
    submittedAt: AT,
    updatedAt: AT,
    submittedBy: { id: USER_ID, name: 'Sara Lab' },
    content: CONTENT,
    slug: null,
    reviewNote: NOTE,
  };
  const summary = {
    id: ID,
    name: 'Rotary evaporator',
    kind: 'NEW',
    status: 'REJECTED',
    submittedAt: AT,
    slug: null,
    reviewNote: NOTE,
    livePage: null,
  };

  it('S04.3 AC4 parses a rejected submission and summary with the note word for word', () => {
    expect(Submission.parse(submission)).toEqual(submission);
    expect(SubmissionSummary.parse(summary)).toEqual(summary);
    expect(MySubmissions.parse({ submissions: [summary] })).toEqual({ submissions: [summary] });
  });

  it('S04.3 AC4 refuses a missing reviewNote, because it is nullable, not optional', () => {
    const withoutNote: Record<string, unknown> = { ...submission };
    const summaryWithoutNote: Record<string, unknown> = { ...summary };
    delete withoutNote.reviewNote;
    delete summaryWithoutNote.reviewNote;

    expect(Submission.safeParse(withoutNote).success).toBe(false);
    expect(SubmissionSummary.safeParse(summaryWithoutNote).success).toBe(false);
  });

  it('S04.3 AC4 refuses a reviewNote that is not a string', () => {
    expect(Submission.safeParse({ ...submission, reviewNote: 42 }).success).toBe(false);
    expect(SubmissionSummary.safeParse({ ...summary, reviewNote: ['a'] }).success).toBe(false);
  });
});

describe('S05.1 kind and live page of a summary', () => {
  const UPDATE_ID = '9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a';
  const live = {
    id: ID,
    kind: 'NEW',
    name: 'Rotary evaporator',
    status: 'APPROVED',
    submittedAt: AT,
    slug: 'rotary-evaporator',
    reviewNote: null,
    livePage: { openUpdate: { id: UPDATE_ID, status: 'PENDING' }, deletionRequest: null },
  };

  it('S05.1 AC1 parses the live row with its open update, and an update row', () => {
    const update = {
      ...live,
      id: UPDATE_ID,
      kind: 'UPDATE',
      status: 'PENDING',
      slug: null,
      livePage: null,
    };

    expect(SubmissionSummary.parse(live)).toEqual(live);
    expect(SubmissionSummary.parse(update)).toEqual(update);
    expect(MySubmissions.parse({ submissions: [update, live] })).toEqual({
      submissions: [update, live],
    });
  });

  it('S05.1 AC1 parses a live row without an open update and with a rejected one', () => {
    expect(LivePage.parse({ openUpdate: null, deletionRequest: null })).toEqual({
      openUpdate: null,
      deletionRequest: null,
    });
    expect(
      LivePage.parse({
        openUpdate: { id: UPDATE_ID, status: 'REJECTED' },
        deletionRequest: null,
      }),
    ).toEqual({
      openUpdate: { id: UPDATE_ID, status: 'REJECTED' },
      deletionRequest: null,
    });
  });

  it('S05.1 AC1 refuses a missing kind or livePage, because both are required', () => {
    const withoutKind: Record<string, unknown> = { ...live };
    const withoutLivePage: Record<string, unknown> = { ...live };
    delete withoutKind.kind;
    delete withoutLivePage.livePage;

    expect(SubmissionSummary.safeParse(withoutKind).success).toBe(false);
    expect(SubmissionSummary.safeParse(withoutLivePage).success).toBe(false);
    expect(SubmissionSummary.safeParse({ ...live, kind: 'COPY' }).success).toBe(false);
  });

  it.each([
    ['an approved open update', { id: UPDATE_ID, status: 'APPROVED' }],
    ['an open update without a uuid', { id: 'not-a-uuid', status: 'PENDING' }],
    ['a missing openUpdate', undefined],
  ])('S05.1 AC1 refuses %s', (_label, openUpdate) => {
    const livePage =
      openUpdate === undefined ? { deletionRequest: null } : { openUpdate, deletionRequest: null };

    expect(LivePage.safeParse(livePage).success).toBe(false);
    expect(SubmissionSummary.safeParse({ ...live, livePage }).success).toBe(false);
  });
});

describe('S05.1 ErrorCode', () => {
  it('S05.1 AC6 knows UPDATE_IN_PROGRESS', () => {
    expect(ErrorCode.safeParse('UPDATE_IN_PROGRESS').success).toBe(true);
  });
});

describe('S05.4 deletion requests', () => {
  const REQUEST_ID = '7c6b5a49-3827-4615-8d4c-3b2a19087f6e';
  const NOTE = 'The instrument is still in room 1.02;\nask Dr. Lee first.';

  it('S05.4 AC1 lists the fixed deletion request statuses', () => {
    expect(DELETION_REQUEST_STATUSES).toEqual(['PENDING', 'REJECTED']);
    expect(DeletionRequestStatus.options).toEqual([...DELETION_REQUEST_STATUSES]);
  });

  it('S05.4 AC1 parses the 201 answer to a request', () => {
    const value = { id: REQUEST_ID, status: 'PENDING', requestedAt: AT };

    expect(DeletionRequest.parse(value)).toEqual(value);
  });

  it.each([
    ['an approved status', { id: REQUEST_ID, status: 'APPROVED', requestedAt: AT }],
    ['a malformed id', { id: 'not-a-uuid', status: 'PENDING', requestedAt: AT }],
    ['a bad date', { id: REQUEST_ID, status: 'PENDING', requestedAt: '26 Nov 2026' }],
    ['a missing date', { id: REQUEST_ID, status: 'PENDING' }],
  ])('S05.4 AC1 refuses a DeletionRequest with %s', (_what, value) => {
    expect(DeletionRequest.safeParse(value).success).toBe(false);
  });

  it('S05.4 AC1 parses a live page with a pending request and no note', () => {
    const value = { openUpdate: null, deletionRequest: { status: 'PENDING', reviewNote: null } };

    expect(LivePage.parse(value)).toEqual(value);
  });

  it('S05.4 AC5 parses a live page with a rejected request and its note word for word', () => {
    const value = { openUpdate: null, deletionRequest: { status: 'REJECTED', reviewNote: NOTE } };

    expect(LivePage.parse(value)).toEqual(value);
  });

  it.each([
    ['a missing deletionRequest', { openUpdate: null }],
    [
      'an approved request',
      { openUpdate: null, deletionRequest: { status: 'APPROVED', reviewNote: null } },
    ],
    ['a request without reviewNote', { openUpdate: null, deletionRequest: { status: 'PENDING' } }],
    [
      'a note that is not a string',
      { openUpdate: null, deletionRequest: { status: 'REJECTED', reviewNote: 7 } },
    ],
  ])('S05.4 AC1 refuses a live page with %s', (_what, value) => {
    expect(LivePage.safeParse(value).success).toBe(false);
  });

  it('S05.4 AC7 knows DELETION_ALREADY_REQUESTED', () => {
    expect(ErrorCode.safeParse('DELETION_ALREADY_REQUESTED').success).toBe(true);
  });
});

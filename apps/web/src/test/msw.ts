import {
  AdminUser,
  AdminUserList,
  AssistantReply,
  CATEGORIES,
  CurrentUser,
  DeletedInstrument,
  DeletionRequest,
  DeletionRequestReview,
  HAZARD_LEVELS,
  HAZARD_PICTOGRAMS,
  HAZARD_TYPES,
  InstrumentSearchResults,
  MetaListsResponse,
  MySubmissions,
  Photo,
  PROTECTIVE_EQUIPMENT,
  PublishedSafetyPage,
  ErrorResponse,
  ReviewDecision,
  ReviewQueue,
  ReviewQueueItem,
  ReviewSubmission,
  SafetyPageContent,
  SafetyPageDisplay,
  SessionResponse,
  Submission,
  type AccountStatus,
  type ErrorCode,
  type LivePage,
  type Role,
} from '@labsafe/shared';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

// The network for the web component tests. Fixtures are parsed with the shared schemas, so they
// always match the contract. Override a handler in one test with `server.use(…)`.

export const metaListsFixture = MetaListsResponse.parse({
  hazardTypes: HAZARD_TYPES,
  protectiveEquipment: PROTECTIVE_EQUIPMENT,
  hazardPictograms: HAZARD_PICTOGRAMS,
  categories: CATEGORIES,
  hazardLevels: HAZARD_LEVELS,
  labRooms: [
    { id: '0b6f8d2e-6a43-4c1b-9d2a-1f3e5a7c9b01', code: 'LAB-101', name: 'Teaching lab 1' },
    { id: '0b6f8d2e-6a43-4c1b-9d2a-1f3e5a7c9b02', code: 'LAB-102', name: 'Teaching lab 2' },
  ],
});

function userFixture(id: string, name: string, role: Role, status: AccountStatus): CurrentUser {
  const email = `${name.split(' ')[0]?.toLowerCase() ?? 'user'}@lab.test`;
  return CurrentUser.parse({ id, name, email, role, status });
}

/** One signed-in account per status, and an admin (S02.1 AC8). */
export const pendingUser = userFixture(
  '5d7e1c2a-3b4f-4a6d-8e9f-0a1b2c3d4e01',
  'Sara Pending',
  'CONTRIBUTOR',
  'PENDING',
);
export const approvedUser = userFixture(
  '5d7e1c2a-3b4f-4a6d-8e9f-0a1b2c3d4e02',
  'Anna Approved',
  'CONTRIBUTOR',
  'APPROVED',
);
export const rejectedUser = userFixture(
  '5d7e1c2a-3b4f-4a6d-8e9f-0a1b2c3d4e03',
  'Rafael Rejected',
  'CONTRIBUTOR',
  'REJECTED',
);
export const adminUser = userFixture(
  '5d7e1c2a-3b4f-4a6d-8e9f-0a1b2c3d4e04',
  'Adam Admin',
  'ADMIN',
  'APPROVED',
);

export const ME = '*/api/auth/me';

/** `GET /api/auth/me` answering with `user` (null: anonymous). Use with `server.use(…)`. */
export function meHandler(user: CurrentUser | null) {
  return http.get(ME, () => HttpResponse.json(SessionResponse.parse({ user })));
}

/** `GET /api/admin/users?status=PENDING` and the two sign-up actions (S02.2). */
export const ADMIN_USERS = '*/api/admin/users';
export const APPROVE = '*/api/admin/users/:id/approve';
export const REJECT = '*/api/admin/users/:id/reject';

function signUpFixture(id: string, name: string, email: string, createdAt: string): AdminUser {
  return AdminUser.parse({ id, name, email, role: 'CONTRIBUTOR', status: 'PENDING', createdAt });
}

/** Two pending sign-ups, oldest first, as the server lists them. Midday UTC, so the date is the same in every time zone of the lab. */
export const pendingSignUps: AdminUser[] = [
  signUpFixture(
    '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01',
    'Olga Older',
    'olga@lab.test',
    '2026-11-23T12:00:00.000Z',
  ),
  signUpFixture(
    '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c02',
    'Nina Newer',
    'nina@lab.test',
    '2026-11-24T12:00:00.000Z',
  ),
];

/** `PUT /api/admin/users/:id/role` (S02.3). */
export const ROLE = '*/api/admin/users/:id/role';

function accountFixture(user: CurrentUser): AdminUser {
  return AdminUser.parse({ ...user, createdAt: '2026-11-02T12:00:00.000Z' });
}

/**
 * The approved accounts as the server lists them, by name then email: the signed-in admin
 * (`adminUser`), an approved contributor (`approvedUser`) and a second admin.
 */
export const approvedAccounts: AdminUser[] = [
  accountFixture(adminUser),
  accountFixture(approvedUser),
  accountFixture(
    userFixture('5d7e1c2a-3b4f-4a6d-8e9f-0a1b2c3d4e05', 'Bruno Boss', 'ADMIN', 'APPROVED'),
  ),
];

/** `GET /api/admin/users` answering with `users`. Use with `server.use(…)`. */
export function adminUsersHandler(users: AdminUser[]) {
  return http.get(ADMIN_USERS, () => HttpResponse.json(AdminUserList.parse({ users })));
}

/** An error body as the API sends it. */
export function errorResponse(statusCode: number, code: ErrorCode, message: string) {
  return HttpResponse.json(ErrorResponse.parse({ statusCode, code, message }), {
    status: statusCode,
  });
}

/** `POST /api/photos`, `GET /api/photos/:id` (S03.1). */
export const PHOTOS = '*/api/photos';
export const PHOTO = '*/api/photos/:id';

/**
 * The name and type of the file in the multipart field `field` of `request`, read from the raw
 * body (MSW's `formData()` can't parse it under jsdom), or undefined when there is none.
 */
export async function uploadedFile(
  request: Request,
  field: string,
): Promise<{ name: string; type: string } | undefined> {
  const body = await request.text();
  const match = new RegExp(
    `Content-Disposition: form-data; name="${field}"; filename="([^"]*)"\\r\\nContent-Type: ([^\\r]*)`,
  ).exec(body);
  return match?.[1] !== undefined && match[2] !== undefined
    ? { name: match[1], type: match[2] }
    : undefined;
}

/** The photo `POST /api/photos` stores by default. */
export const photoFixture = Photo.parse({
  id: '9c4e2a1b-7d3f-4e5a-8b6c-1d2e3f4a5b01',
  width: 1600,
  height: 1200,
});

/** `POST /api/submissions`, `GET /api/submissions/mine` (S03.1). */
export const SUBMISSIONS = '*/api/submissions';
export const MY_SUBMISSIONS = '*/api/submissions/mine';

/** A complete, valid "Rotary evaporator" page, as the shared schema returns it. */
export const rotavapContent = SafetyPageContent.parse({
  name: 'Rotary evaporator',
  photoId: photoFixture.id,
  manufacturer: 'Büchi',
  model: null,
  category: 'SEPARATION_EVAPORATION',
  labRoomId: metaListsFixture.labRooms[0]?.id,
  description: 'Removes solvents under reduced pressure.',
  responsibleName: 'Dr. Lee',
  responsibleContact: 'lee@lab.test',
  hazardLevel: 'MEDIUM',
  trainingRequired: true,
  trainingGivenBy: 'Dr. Lee',
  hazards: [{ type: 'HOT_SURFACE', note: 'The water bath reaches 90 °C.' }],
  noSignificantHazards: false,
  pictograms: ['FLAMMABLE'],
  protectiveEquipment: [{ item: 'SAFETY_GLASSES', note: null }],
  standardLabAttireOnly: false,
  beforeUse: 'Check the glassware for cracks.',
  safeOperation: 'Start the rotation before the vacuum.',
  doNot: 'Do not heat a closed system.',
  emergency: 'Stop the bath, vent the system and call for help.',
  emergencyPhone: '112',
  emergencyEquipment: {
    EYEWASH: { kind: 'LOCATION', location: 'Next to the door' },
    SAFETY_SHOWER: { kind: 'LOCATION', location: 'Corridor, room 1.02' },
    FIRE_EXTINGUISHER: { kind: 'LOCATION', location: 'Left of the fume hood' },
    SPILL_KIT: { kind: 'LOCATION', location: 'Under the sink' },
    FIRST_AID_KIT: { kind: 'LOCATION', location: 'On the wall by the door' },
    EMERGENCY_STOP: { kind: 'NOT_APPLICABLE' },
  },
});

/** `rotavapContent` as `SafetyPageView` shows it (S04.1): its room filled in, never approved. */
export const rotavapDisplay = SafetyPageDisplay.parse({
  content: rotavapContent,
  labRoom: metaListsFixture.labRooms[0],
  lastApproved: null,
});

/** The 201 answer to submitting `rotavapContent` as `approvedUser`. Midday UTC, as above. */
export const rotavapSubmission = Submission.parse({
  id: '3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e01',
  kind: 'NEW',
  status: 'PENDING',
  submittedAt: '2026-11-24T12:00:00.000Z',
  updatedAt: '2026-11-24T12:00:00.000Z',
  submittedBy: { id: approvedUser.id, name: approvedUser.name },
  content: rotavapContent,
  slug: null,
  reviewNote: null,
});

/** `GET /api/submissions/mine` with the submitted "Rotary evaporator". */
export const mySubmissionsFixture = MySubmissions.parse({
  submissions: [
    {
      id: rotavapSubmission.id,
      kind: 'NEW',
      name: rotavapSubmission.content.name,
      status: rotavapSubmission.status,
      submittedAt: rotavapSubmission.submittedAt,
      slug: null,
      reviewNote: null,
      livePage: null,
    },
  ],
});

/** `GET /api/submissions/mine` answering with `list`. Use with `server.use(…)`. */
export function mySubmissionsHandler(list: MySubmissions) {
  return http.get(MY_SUBMISSIONS, () => HttpResponse.json(MySubmissions.parse(list)));
}

/** `GET` and `PUT /api/submissions/:id` (S03.2). It also matches `/mine`: a GET handler must fall through (return undefined) for other ids. */
export const SUBMISSION = '*/api/submissions/:id';

/** `GET /api/admin/review-queue` (S04.1). */
export const REVIEW_QUEUE = '*/api/admin/review-queue';

/**
 * Three pending pages, oldest submission first, as the server lists them: one by
 * `approvedUser`, one by a second contributor and the signed-in admin's own. Midday UTC.
 */
export const reviewQueueFixture = ReviewQueue.parse({
  items: [
    {
      id: '4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2c01',
      name: 'Rotary evaporator',
      kind: 'NEW',
      submittedBy: { id: approvedUser.id, name: approvedUser.name },
      submittedAt: '2026-11-23T12:00:00.000Z',
    },
    {
      id: '4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2c02',
      name: 'Fume hood',
      kind: 'NEW',
      submittedBy: { id: '5d7e1c2a-3b4f-4a6d-8e9f-0a1b2c3d4e06', name: 'Carla Contributor' },
      submittedAt: '2026-11-24T12:00:00.000Z',
    },
    {
      id: '4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2c03',
      name: 'Centrifuge',
      kind: 'NEW',
      submittedBy: { id: adminUser.id, name: adminUser.name },
      submittedAt: '2026-11-25T12:00:00.000Z',
    },
  ],
});

/** `GET /api/admin/review-queue` answering with `queue`. Use with `server.use(…)`. */
export function reviewQueueHandler(queue: ReviewQueue) {
  return http.get(REVIEW_QUEUE, () => HttpResponse.json(ReviewQueue.parse(queue)));
}

/** `GET /api/admin/submissions/:id` (S04.1). */
export const ADMIN_SUBMISSION = '*/api/admin/submissions/:id';

/** The queue's first page, "Rotary evaporator" by `approvedUser`, as the admin's preview loads it. */
export const reviewSubmissionFixture = ReviewSubmission.parse({
  id: reviewQueueFixture.items[0]?.id,
  kind: 'NEW',
  status: 'PENDING',
  submittedAt: reviewQueueFixture.items[0]?.submittedAt,
  submittedBy: { id: approvedUser.id, name: approvedUser.name },
  version: 1,
  liveSlug: null,
  page: rotavapDisplay,
});

/**
 * `GET /api/admin/submissions/:id` answering with `submission` for its own id and 404 for any
 * other. Use with `server.use(…)`.
 */
export function reviewSubmissionHandler(submission: ReviewSubmission) {
  return http.get(ADMIN_SUBMISSION, ({ params }) =>
    params.id === submission.id
      ? HttpResponse.json(ReviewSubmission.parse(submission))
      : errorResponse(404, 'NOT_FOUND', 'Not found.'),
  );
}

/** `POST /api/admin/submissions/:id/approve` (S04.2). */
export const APPROVE_SUBMISSION = '*/api/admin/submissions/:id/approve';

/** The 200 answer to approving `reviewSubmissionFixture`: published at `rotary-evaporator`. */
export const approveDecisionFixture = ReviewDecision.parse({
  id: reviewSubmissionFixture.id,
  status: 'APPROVED',
  slug: 'rotary-evaporator',
});

/** `POST /api/admin/submissions/:id/reject` (S04.3). */
export const REJECT_SUBMISSION = '*/api/admin/submissions/:id/reject';

/** The 200 answer to rejecting `reviewSubmissionFixture`: a rejected page has no public address. */
export const rejectDecisionFixture = ReviewDecision.parse({
  id: reviewSubmissionFixture.id,
  status: 'REJECTED',
  slug: null,
});

/** `GET /api/instruments/:slug` (S04.2): a published page for anyone. */
export const INSTRUMENT = '*/api/instruments/:slug';

/**
 * "Rotary evaporator" as the public page loads it once `adminUser` approved it: no contributor,
 * no email, no version. Midday UTC, so the date is the same in every time zone of the lab.
 */
export const publishedPageFixture = PublishedSafetyPage.parse({
  slug: approveDecisionFixture.slug,
  page: {
    ...rotavapDisplay,
    lastApproved: { at: '2026-11-26T12:00:00.000Z', approverName: adminUser.name },
  },
});

/**
 * `GET /api/instruments/:slug` answering with `published` for its own slug and 404 for any other.
 * Use with `server.use(…)`.
 */
export function publishedPageHandler(published: PublishedSafetyPage) {
  return http.get(INSTRUMENT, ({ params }) =>
    params.slug === published.slug
      ? HttpResponse.json(PublishedSafetyPage.parse(published))
      : errorResponse(404, 'NOT_FOUND', 'Not found.'),
  );
}

/** `GET /api/instruments?q=` plus filters (S06.1, S06.2): search the published pages, for anyone. */
export const INSTRUMENTS = '*/api/instruments';

/** The query of a `GET /api/instruments` request, with each filter from `getAll` (E06-D5). */
export type InstrumentSearchRequestQuery = {
  q: string | null;
  category: string[];
  labRoomId: string[];
  hazard: string[];
  protectiveEquipment: string[];
  hazardLevel: string[];
};

/** Reads `q` and the five repeated filters from a search request URL. */
export function readInstrumentSearchRequest(url: string): InstrumentSearchRequestQuery {
  const params = new URL(url).searchParams;
  return {
    q: params.get('q'),
    category: params.getAll('category'),
    labRoomId: params.getAll('labRoomId'),
    hazard: params.getAll('hazard'),
    protectiveEquipment: params.getAll('protectiveEquipment'),
    hazardLevel: params.getAll('hazardLevel'),
  };
}

/** Three published pages as the server lists them: alphabetical, case ignored (S06.1 AC1). */
export const searchResultsFixture = InstrumentSearchResults.parse({
  items: [
    {
      slug: 'autoclave',
      name: 'autoclave',
      photoId: '7c6b5a4d-3e2f-4a1b-9c0d-8e7f6a5b4c01',
      labRoom: metaListsFixture.labRooms[1],
      hazardLevel: 'HIGH',
    },
    {
      slug: 'balance',
      name: 'Balance',
      photoId: '7c6b5a4d-3e2f-4a1b-9c0d-8e7f6a5b4c02',
      labRoom: metaListsFixture.labRooms[0],
      hazardLevel: 'LOW',
    },
    {
      slug: publishedPageFixture.slug,
      name: rotavapContent.name,
      photoId: rotavapContent.photoId,
      labRoom: metaListsFixture.labRooms[0],
      hazardLevel: rotavapContent.hazardLevel,
    },
  ],
});

/**
 * `GET /api/instruments` answering with `results`, or with a function of the parsed query (filters
 * via `getAll`). Use with `server.use(…)`.
 */
export function instrumentSearchHandler(
  results:
    | InstrumentSearchResults
    | ((query: InstrumentSearchRequestQuery) => Response | Promise<Response>),
) {
  return http.get(INSTRUMENTS, ({ request }) => {
    const query = readInstrumentSearchRequest(request.url);
    if (typeof results === 'function') return results(query);
    return HttpResponse.json(InstrumentSearchResults.parse(results));
  });
}

/** `POST /api/instruments/:slug/updates` (S05.1): suggest an update of a published page. */
export const INSTRUMENT_UPDATES = '*/api/instruments/:slug/updates';

/**
 * `GET /api/submissions/mine` of `approvedUser` once "Rotary evaporator" was published: its one
 * row is the live version (`livePage`), with `openUpdate` and `deletionRequest` (default: none).
 */
export function liveSubmissionsFixture(
  openUpdate: LivePage['openUpdate'] = null,
  deletionRequest: LivePage['deletionRequest'] = null,
): MySubmissions {
  return MySubmissions.parse({
    submissions: [
      {
        id: rotavapSubmission.id,
        kind: 'NEW',
        name: rotavapSubmission.content.name,
        status: 'APPROVED',
        submittedAt: rotavapSubmission.submittedAt,
        slug: publishedPageFixture.slug,
        reviewNote: null,
        livePage: { openUpdate, deletionRequest },
      },
    ],
  });
}

/** The 201 answer to suggesting an update of "Rotary evaporator" as `approvedUser`. */
export const rotavapUpdateSubmission = Submission.parse({
  ...rotavapSubmission,
  id: '3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e02',
  kind: 'UPDATE',
  submittedAt: '2026-11-27T12:00:00.000Z',
  updatedAt: '2026-11-27T12:00:00.000Z',
});

/** `DELETE /api/admin/instruments/:slug` (S05.3): an admin deletes a published page. */
export const ADMIN_INSTRUMENT = '*/api/admin/instruments/:slug';

/** The 200 answer to deleting "Rotary evaporator": its slug and the live version's name. */
export const deletedInstrumentFixture = DeletedInstrument.parse({
  slug: publishedPageFixture.slug,
  name: rotavapContent.name,
});

/** `POST /api/instruments/:slug/deletion-request` (S05.4): the author asks an admin to delete. */
export const INSTRUMENT_DELETION_REQUEST = '*/api/instruments/:slug/deletion-request';

/** The 201 answer to requesting deletion of "Rotary evaporator" as `approvedUser`. Midday UTC. */
export const deletionRequestFixture = DeletionRequest.parse({
  id: '6b5a4c3d-2e1f-4a0b-9c8d-7e6f5a4b3c01',
  status: 'PENDING',
  requestedAt: '2026-11-28T12:00:00.000Z',
});

/** `GET /api/admin/deletion-requests/:id` and its reject (S05.4). */
export const ADMIN_DELETION_REQUEST = '*/api/admin/deletion-requests/:id';
export const REJECT_DELETION_REQUEST = '*/api/admin/deletion-requests/:id/reject';

/** The queue row of `deletionRequestFixture`: the live version's name, who asked and when. */
export const deletionRequestQueueItem = ReviewQueueItem.parse({
  id: deletionRequestFixture.id,
  name: rotavapContent.name,
  kind: 'DELETION_REQUEST',
  submittedBy: { id: approvedUser.id, name: approvedUser.name },
  submittedAt: deletionRequestFixture.requestedAt,
});

/** `deletionRequestFixture` as the admin opens it: the live page as the public sees it. */
export const deletionRequestReviewFixture = DeletionRequestReview.parse({
  id: deletionRequestFixture.id,
  status: 'PENDING',
  requestedAt: deletionRequestFixture.requestedAt,
  requestedBy: { id: approvedUser.id, name: approvedUser.name },
  slug: publishedPageFixture.slug,
  page: publishedPageFixture.page,
});

/**
 * `GET /api/admin/deletion-requests/:id` answering with `review` for its own id and 404 for any
 * other. Use with `server.use(…)`.
 */
export function deletionRequestReviewHandler(review: DeletionRequestReview) {
  return http.get(ADMIN_DELETION_REQUEST, ({ params }) =>
    params.id === review.id
      ? HttpResponse.json(DeletionRequestReview.parse(review))
      : errorResponse(404, 'NOT_FOUND', 'Not found.'),
  );
}

/** The 200 answer to rejecting `deletionRequestFixture`. */
export const rejectDeletionRequestDecisionFixture = ReviewDecision.parse({
  id: deletionRequestFixture.id,
  status: 'REJECTED',
  slug: null,
});

/** `POST /api/assistant/ask` (S07.1): one question in, one reply out, the same for everyone. */
export const ASSISTANT_ASK = '*/api/assistant/ask';

/** The question of S07.1 AC2, about the seeded "Hot plate stirrer Rhine". */
export const glovesQuestion = 'Which gloves do I need for the Hot plate stirrer Rhine?';

/** The 200 answer to `glovesQuestion`: it names the gloves and cites the page it read. */
export const assistantAnswerFixture = AssistantReply.parse({
  status: 'answered',
  answer: 'Protective equipment: Heat-resistant gloves (handle the hot plate only with them).',
  sources: [{ slug: 'hot-plate-stirrer-rhine', name: 'Hot plate stirrer Rhine' }],
});

/** The 200 answer to a question no published page covers (S07.1 AC3). */
export const assistantUnknownFixture = AssistantReply.parse({ status: 'unknown' });

/** `POST /api/assistant/ask` answering with `reply`. Use with `server.use(…)`. */
export function assistantAskHandler(reply: AssistantReply) {
  return http.post(ASSISTANT_ASK, () => HttpResponse.json(AssistantReply.parse(reply)));
}

export const handlers = [
  http.get('*/api/meta/lists', () => HttpResponse.json(metaListsFixture)),
  // By default nobody is signed in.
  meHandler(null),
  // Every test that lands on `/contribute` loads My submissions (S03.1); by default it is empty.
  http.get(MY_SUBMISSIONS, () => HttpResponse.json(MySubmissions.parse({ submissions: [] }))),
  // `/` is the search page (S06.1); by default it lists the three published pages.
  instrumentSearchHandler(searchResultsFixture),
  // `/assistant` (S07.1): by default every question gets the "Hot plate stirrer Rhine" answer.
  assistantAskHandler(assistantAnswerFixture),
];

export const server = setupServer(...handlers);

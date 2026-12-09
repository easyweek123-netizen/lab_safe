import { MySubmissions, PublishedSafetyPage, SafetyPageContent, Submission } from '@labsafe/shared';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import {
  adminUser,
  approvedUser,
  errorResponse,
  INSTRUMENT,
  INSTRUMENT_UPDATES,
  liveSubmissionsFixture,
  meHandler,
  MY_SUBMISSIONS,
  mySubmissionsHandler,
  pendingUser,
  PHOTOS,
  publishedPageFixture,
  publishedPageHandler,
  rejectedUser,
  rotavapContent,
  rotavapUpdateSubmission,
  server,
} from '../../test/msw';
import { renderApp } from '../../test/render';

const SLUG = 'rotary-evaporator';
const PAGE = `/contribute/suggest-update/${SLUG}`;
const SUMMARY_HEADING = "Your page can't be submitted yet. Fix these fields:";
const NEW_SAFE_OPERATION = 'Start the rotation, then the vacuum, then lower the flask.';
const NEW_PHOTO_ID = '9c4e2a1b-7d3f-4e5a-8b6c-1d2e3f4a5b02';
const CONFIRMATION = 'Your update of Rotary evaporator was submitted and is waiting for review.';
const NOT_AUTHOR = "Only the page's author can suggest an update.";
const OPEN_UPDATE_ID = '3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e02';

/**
 * Signs in `user`, answers My submissions with `mine` (counting the reads), the public page and
 * `POST /api/instruments/:slug/updates` with `respond` (default: the 201 update). Returns the
 * reads of My submissions and the bodies sent.
 */
function setUp({
  user = approvedUser,
  mine = liveSubmissionsFixture(),
  respond,
}: {
  user?: typeof approvedUser;
  mine?: MySubmissions;
  respond?: (body: SafetyPageContent) => Response | Promise<Response>;
} = {}) {
  const reads = { mine: 0 };
  const sent: unknown[] = [];
  server.use(
    meHandler(user),
    http.get(MY_SUBMISSIONS, () => {
      reads.mine += 1;
      return HttpResponse.json(MySubmissions.parse(mine));
    }),
    publishedPageHandler(publishedPageFixture),
    http.post(INSTRUMENT_UPDATES, async ({ request }) => {
      const body = SafetyPageContent.parse(await request.json());
      sent.push(body);
      return respond
        ? respond(body)
        : HttpResponse.json(Submission.parse({ ...rotavapUpdateSubmission, content: body }), {
            status: 201,
          });
    }),
  );
  return { reads, sent };
}

async function openForm(path = PAGE) {
  const app = renderApp(path);
  await screen.findByRole('heading', { level: 1, name: 'Suggest an update' });
  await screen.findByRole('button', { name: 'Submit for review' });
  return app;
}

async function pressSubmit(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Submit for review' }));
}

async function changeSafeOperation(user: UserEvent, text = NEW_SAFE_OPERATION) {
  await user.clear(screen.getByLabelText('Safe operation'));
  await user.type(screen.getByLabelText('Safe operation'), text);
}

afterEach(() => {
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});

describe('SuggestUpdatePage', { timeout: 30_000 }, () => {
  it('S05.1 AC2 opens from "Suggest an update" with the form filled in with the live version', async () => {
    setUp();
    const { user, router } = renderApp('/contribute');

    await user.click(await screen.findByRole('link', { name: 'Suggest an update' }));

    expect(router.state.location.pathname).toBe(PAGE);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Suggest an update' }),
    ).toBeInTheDocument();
    await screen.findByRole('button', { name: 'Submit for review' });
    expect(screen.getByLabelText('Name')).toHaveValue('Rotary evaporator');
    expect(screen.getByRole('img', { name: 'Photo of the instrument' })).toHaveAttribute(
      'src',
      `/api/photos/${rotavapContent.photoId}`,
    );
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument();
    expect(screen.getByLabelText('Manufacturer (optional)')).toHaveValue('Büchi');
    expect(screen.getByLabelText('Category')).toHaveDisplayValue('Separation & evaporation');
    expect(screen.getByLabelText('Lab room')).toHaveDisplayValue('Teaching lab 1 (LAB-101)');
    expect(screen.getByLabelText('Short description')).toHaveValue(rotavapContent.description);
    expect(screen.getByRole('radio', { name: 'Medium' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Hot surface / heat' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Flammable' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Safety glasses' })).toBeChecked();
    expect(screen.getByLabelText('Safe operation')).toHaveValue(rotavapContent.safeOperation);
    expect(screen.getByLabelText('Emergency phone number')).toHaveValue('112');
    expect(screen.getByRole('textbox', { name: 'Where is the eyewash?' })).toHaveValue(
      'Next to the door',
    );
    expect(
      within(screen.getByRole('group', { name: 'Emergency stop' })).getByRole('checkbox', {
        name: 'Not applicable',
      }),
    ).toBeChecked();
  });

  it.each([
    ['fails', () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')],
    ['answers "not found"', () => errorResponse(404, 'NOT_FOUND', 'Not found.')],
    [
      'answers other content',
      () =>
        HttpResponse.json(
          PublishedSafetyPage.parse({
            ...publishedPageFixture,
            page: {
              ...publishedPageFixture.page,
              content: { ...rotavapContent, safeOperation: 'Changed elsewhere.' },
            },
          }),
        ),
    ],
  ])('S05.1 AC2 keeps what was typed when a background refresh %s', async (_case, refresh) => {
    setUp();
    let refreshes = 0;
    const { user } = await openForm();
    server.use(
      http.get(INSTRUMENT, () => {
        refreshes += 1;
        return refresh();
      }),
      // An update opened elsewhere meanwhile: the open form still stays.
      mySubmissionsHandler(liveSubmissionsFixture({ id: OPEN_UPDATE_ID, status: 'PENDING' })),
    );
    await changeSafeOperation(user);

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => expect(refreshes).toBe(1));
    await act(() => delay(50));
    expect(screen.getByLabelText('Safe operation')).toHaveValue(NEW_SAFE_OPERATION);
    expect(screen.getByLabelText('Name')).toHaveValue('Rotary evaporator');
    expect(screen.getByRole('button', { name: 'Submit for review' })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('S05.1 AC3 sends the changed text and photo, shows "Submitting…" and goes to /contribute with the confirmation', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { reads, sent } = setUp({
      respond: async (body) => {
        await gate;
        return HttpResponse.json(Submission.parse({ ...rotavapUpdateSubmission, content: body }), {
          status: 201,
        });
      },
    });
    server.use(
      http.post(PHOTOS, () =>
        HttpResponse.json({ id: NEW_PHOTO_ID, width: 1600, height: 1200 }, { status: 201 }),
      ),
    );
    const { user, router } = await openForm();
    await changeSafeOperation(user);
    await user.upload(
      screen.getByLabelText('Photo'),
      new File([new Uint8Array(2048)], 'new.jpg', { type: 'image/jpeg' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Photo of the instrument' })).toHaveAttribute(
        'src',
        `/api/photos/${NEW_PHOTO_ID}`,
      ),
    );
    const readsBefore = reads.mine;

    await pressSubmit(user);

    expect(await screen.findByRole('button', { name: 'Submitting…' })).toBeDisabled();
    release();
    await waitFor(() => expect(router.state.location.pathname).toBe('/contribute'));
    expect(router.state.location.state).toEqual({ confirmation: CONFIRMATION });
    expect(sent).toEqual([
      { ...rotavapContent, photoId: NEW_PHOTO_ID, safeOperation: NEW_SAFE_OPERATION },
    ]);
    expect(await screen.findByText(CONFIRMATION)).toHaveAttribute('role', 'status');
    // My submissions was read again after the submit (invalidated).
    expect(reads.mine).toBeGreaterThan(readsBefore);
  });

  it('S05.1 AC3 accepts keeping the live photo', async () => {
    const { sent } = setUp();
    const { user, router } = await openForm();
    await changeSafeOperation(user);

    await pressSubmit(user);

    await waitFor(() => expect(router.state.location.pathname).toBe('/contribute'));
    expect(sent).toEqual([{ ...rotavapContent, safeOperation: NEW_SAFE_OPERATION }]);
  });

  it('S05.1 AC4 refuses a cleared required field with the S03.1 summary and sends nothing', async () => {
    const { sent } = setUp();
    const { user, router } = await openForm();
    await user.clear(screen.getByLabelText('Safe operation'));

    await pressSubmit(user);

    const summary = await screen.findByRole('alert');
    expect(summary).toHaveTextContent(SUMMARY_HEADING);
    expect(within(summary).getByRole('link', { name: /^Safe operation/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Safe operation')).toHaveAttribute('aria-invalid', 'true');
    expect(sent).toEqual([]);
    expect(router.state.location.pathname).toBe(PAGE);
  });

  it("S05.1 AC4 shows the server's photo and lab room fields in the summary and next to their inputs", async () => {
    setUp({
      respond: () =>
        HttpResponse.json(
          {
            statusCode: 400,
            code: 'VALIDATION_FAILED',
            message: 'Validation failed',
            fields: [
              { path: 'photoId', message: 'Upload a photo' },
              { path: 'labRoomId', message: 'Choose a lab room' },
            ],
          },
          { status: 400 },
        ),
    });
    const { user } = await openForm();

    await pressSubmit(user);

    const summary = await screen.findByRole('alert');
    expect(summary).toHaveTextContent(SUMMARY_HEADING);
    expect(summary).toHaveTextContent('Lab room: Choose a lab room');
    expect(summary).toHaveTextContent('Upload a photo');
    expect(screen.getByLabelText('Lab room')).toHaveAccessibleDescription('Choose a lab room');
  });

  it.each([
    ['pending', 'PENDING'],
    ['rejected', 'REJECTED'],
  ] as const)(
    'S05.1 AC5 shows "This page already has an update in progress." and "Open your update" for a %s update, with no form',
    async (_case, status) => {
      setUp({ mine: liveSubmissionsFixture({ id: OPEN_UPDATE_ID, status }) });
      renderApp(PAGE);

      expect(
        await screen.findByText('This page already has an update in progress.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open your update' })).toHaveAttribute(
        'href',
        `/contribute/submissions/${OPEN_UPDATE_ID}`,
      );
      expect(
        screen.getByRole('heading', { level: 1, name: 'Suggest an update' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Submit for review' })).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    },
  );

  it.each([
    ['pending', 'An update is awaiting review.'],
    ['rejected', 'An update of this page was rejected. Fix it from My submissions.'],
  ])(
    'S05.1 AC6 shows the 409 message for a %s update in the alert and keeps everything typed',
    async (_case, message) => {
      const { sent } = setUp({
        respond: () => errorResponse(409, 'UPDATE_IN_PROGRESS', message),
      });
      const { user, router } = await openForm();
      await changeSafeOperation(user);

      await pressSubmit(user);

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(sent).toHaveLength(1);
      expect(router.state.location.pathname).toBe(PAGE);
      expect(screen.getByLabelText('Safe operation')).toHaveValue(NEW_SAFE_OPERATION);
      expect(screen.getByRole('button', { name: 'Submit for review' })).toBeEnabled();
    },
  );

  it.each([
    ['a second approved contributor', approvedUser],
    ["an admin who didn't post the page", adminUser],
  ])('S05.1 AC7 shows "%s" the not-the-author message and no form', async (_case, user) => {
    setUp({ user, mine: MySubmissions.parse({ submissions: [] }) });
    renderApp(PAGE);

    expect(await screen.findByText(NOT_AUTHOR)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Suggest an update' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit for review' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
  });

  it('S05.1 AC7 shows the not-the-author message when only an older approved row has this slug', async () => {
    const live = liveSubmissionsFixture().submissions[0];
    setUp({
      mine: MySubmissions.parse({ submissions: [{ ...live, livePage: null }] }),
    });
    renderApp(PAGE);

    expect(await screen.findByText(NOT_AUTHOR)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit for review' })).not.toBeInTheDocument();
  });

  it('S05.1 AC10 shows status "Loading…" while the page loads', async () => {
    setUp();
    server.use(
      http.get(INSTRUMENT, async () => {
        await delay('infinite');
        return HttpResponse.json(publishedPageFixture);
      }),
    );
    renderApp(PAGE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Suggest an update' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(screen.queryByText(NOT_AUTHOR)).not.toBeInTheDocument();
  });

  it('S05.1 AC10 shows "Page not found" for a slug that isn\'t published', async () => {
    setUp();
    renderApp('/contribute/suggest-update/fume-hood');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(NOT_AUTHOR)).not.toBeInTheDocument();
  });

  it('S05.1 AC10 shows "Page not found" for a 400 from the server', async () => {
    setUp();
    server.use(
      http.get(INSTRUMENT, () => errorResponse(400, 'VALIDATION_FAILED', 'Validation failed')),
    );
    renderApp(PAGE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
  });

  it('S05.1 AC10 shows "Page not found" for a malformed slug without asking the server', async () => {
    setUp();
    let asked = 0;
    server.use(
      http.get(INSTRUMENT, () => {
        asked += 1;
        return HttpResponse.json(publishedPageFixture);
      }),
    );
    renderApp(`/contribute/suggest-update/${'a'.repeat(201)}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(asked).toBe(0);
  });

  it.each([
    ['the public page', INSTRUMENT],
    ['My submissions', MY_SUBMISSIONS],
    ['the lists', '*/api/meta/lists'],
  ])(
    'S05.1 AC10 shows "Couldn\'t load this page, try again." when %s fails, and Retry loads the form',
    async (_case, path) => {
      setUp();
      server.use(
        http.get(path, () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'), {
          once: true,
        }),
      );
      const { user } = renderApp(PAGE);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        "Couldn't load this page, try again.",
      );
      expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Retry' }));

      await screen.findByRole('button', { name: 'Submit for review' });
      expect(screen.getByLabelText('Safe operation')).toHaveValue(rotavapContent.safeOperation);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('S05.1 AC10 sends at once while offline and keeps what was typed', async () => {
    const { sent } = setUp({ respond: () => HttpResponse.error() });
    const { user } = await openForm();
    await changeSafeOperation(user);
    onlineManager.setOnline(false);

    await pressSubmit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't reach LabSafe. Your page is still here; check your connection and try again.",
    );
    expect(sent).toHaveLength(1);
    expect(screen.getByLabelText('Safe operation')).toHaveValue(NEW_SAFE_OPERATION);
  });

  it.each([
    [
      '401',
      () => errorResponse(401, 'UNAUTHENTICATED', 'Log in first'),
      'Your session has ended. Log in again in another tab, then try again here.',
    ],
    ['403', () => errorResponse(403, 'FORBIDDEN', 'Forbidden'), "Your account can't submit pages."],
    [
      '500',
      () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'),
      'Something went wrong on our side. Your page is still here; try again.',
    ],
  ])(
    'S05.1 AC10 shows the S03.1 failure message for a %s and keeps what was typed',
    async (_case, respond, message) => {
      setUp({ respond });
      const { user, router } = await openForm();
      await changeSafeOperation(user);

      await pressSubmit(user);

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(router.state.location.pathname).toBe(PAGE);
      expect(screen.getByLabelText('Safe operation')).toHaveValue(NEW_SAFE_OPERATION);
      // The gate still shows the form: `me` was not asked again.
      expect(
        screen.getByRole('heading', { level: 1, name: 'Suggest an update' }),
      ).toBeInTheDocument();
    },
  );

  it('S05.1 AC10 sends an anonymous visitor to log in', async () => {
    server.use(meHandler(null));
    const { router } = renderApp(PAGE);

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toBe(`?next=${PAGE}`);
  });

  it.each([
    ['pending', pendingUser, 'Your account is waiting for approval.'],
    ['rejected', rejectedUser, 'Your sign-up was not approved.'],
  ])('S05.1 AC10 shows a %s account the notice', async (_case, user, notice) => {
    server.use(meHandler(user));
    renderApp(PAGE);

    expect(await screen.findByText(notice)).toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
  });
});

import { PublishedSafetyPage, ReviewSubmission, type ReviewQueueItem } from '@labsafe/shared';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ADMIN_SUBMISSION,
  adminUser,
  APPROVE_SUBMISSION,
  approveDecisionFixture,
  approvedUser,
  errorResponse,
  INSTRUMENT,
  meHandler,
  publishedPageFixture,
  publishedPageHandler,
  REJECT_SUBMISSION,
  rejectDecisionFixture,
  REVIEW_QUEUE,
  reviewQueueFixture,
  reviewQueueHandler,
  reviewSubmissionFixture,
  reviewSubmissionHandler,
  rotavapContent,
  rotavapDisplay,
  server,
} from '../../test/msw';
import { renderApp } from '../../test/render';

const PAGE = `/admin/review/${reviewSubmissionFixture.id}`;
const UNKNOWN = '/admin/review/4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2cff';

/** Counts the reads of `GET /api/admin/submissions/:id`, answering each with `respond`. */
function countingHandler(respond: (call: number) => Response | Promise<Response>) {
  const reads = { count: 0 };
  server.use(
    http.get(ADMIN_SUBMISSION, () => {
      reads.count += 1;
      return respond(reads.count);
    }),
  );
  return reads;
}

describe('Review a page', () => {
  afterEach(() => {
    focusManager.setFocused(undefined);
  });

  it('S04.1 AC4 opens "Rotary evaporator" from the list and shows h1 "Review a new page", the submitter, the date and the view', async () => {
    server.use(
      meHandler(adminUser),
      reviewQueueHandler(reviewQueueFixture),
      reviewSubmissionHandler(reviewSubmissionFixture),
    );
    const { user, router } = renderApp('/admin/review');

    const [first] = reviewQueueFixture.items as [ReviewQueueItem];
    await user.click(await screen.findByRole('link', { name: first.name }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Review a new page' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(PAGE);
    expect(
      screen.getByText(
        (_text, element) =>
          element?.tagName === 'P' &&
          element.textContent === `Submitted by ${approvedUser.name} on 23 Nov 2026`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: rotavapContent.name }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: `Photo of ${rotavapContent.name}` })).toHaveAttribute(
      'src',
      expect.stringContaining(rotavapContent.photoId) as string,
    );
    expect(screen.getByRole('article')).toHaveTextContent('Hazard level: Medium');
    expect(screen.getByRole('heading', { level: 3, name: 'Before use' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('S04.1 AC4 shows the submitter only above the view, and no "Last approved" line', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    renderApp(PAGE);

    const article = await screen.findByRole('article');
    expect(within(article).queryByText(/Last approved/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Last approved/)).not.toBeInTheDocument();
    expect(within(article).queryByText(new RegExp(approvedUser.name))).not.toBeInTheDocument();
    // S04.2 adds the decision panel above the view: no decision button inside the view itself.
    expect(
      within(article).queryByRole('button', { name: /Approve|Reject/ }),
    ).not.toBeInTheDocument();
  });

  it('S04.1 AC6 shows status "Loading…" while the page loads', async () => {
    server.use(
      meHandler(adminUser),
      http.get(ADMIN_SUBMISSION, async () => {
        await delay('infinite');
        return HttpResponse.json(reviewSubmissionFixture);
      }),
    );
    renderApp(PAGE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Review a new page' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('S04.1 AC6 shows "Page not found" for an unknown id', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    renderApp(UNKNOWN);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Review a new page' })).not.toBeInTheDocument();
  });

  it('S04.1 AC6 shows "Page not found" for a malformed id without asking the server', async () => {
    server.use(meHandler(adminUser));
    const reads = countingHandler(() =>
      errorResponse(400, 'VALIDATION_FAILED', 'Validation failed'),
    );
    renderApp('/admin/review/not-a-uuid');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    await act(() => delay(20));
    expect(reads.count).toBe(0);
  });

  it('S04.1 AC6 shows "Page not found" for a 400 from the server', async () => {
    server.use(meHandler(adminUser));
    countingHandler(() => errorResponse(400, 'VALIDATION_FAILED', 'Validation failed'));
    renderApp(PAGE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['a 500', () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')],
    ['a network error', () => HttpResponse.error()],
  ])(
    'S04.1 AC6 shows "Couldn\'t load this page, try again." on %s and Retry loads it',
    async (_l, fail) => {
      server.use(meHandler(adminUser));
      const reads = countingHandler((call) =>
        call === 1 ? fail() : HttpResponse.json(reviewSubmissionFixture),
      );
      const { user } = renderApp(PAGE);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        "Couldn't load this page, try again.",
      );
      expect(
        screen.getByRole('heading', { level: 1, name: 'Review a new page' }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      expect(
        await screen.findByRole('heading', { level: 2, name: rotavapContent.name }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(reads.count).toBe(2);
    },
  );

  it.each([
    ['a 500', () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')],
    ['a 404', () => errorResponse(404, 'NOT_FOUND', 'Not found.')],
  ])('S04.1 AC6 keeps the preview when a background refresh fails with %s', async (_l, fail) => {
    server.use(meHandler(adminUser));
    const reads = countingHandler((call) =>
      call === 1 ? HttpResponse.json(reviewSubmissionFixture) : fail(),
    );
    const { queryClient } = renderApp(PAGE);
    expect(await screen.findByRole('article')).toBeInTheDocument();

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(reads.count).toBe(2));
    await waitFor(() =>
      expect(
        queryClient.getQueryState(['admin-submissions', reviewSubmissionFixture.id])?.fetchStatus,
      ).toBe('idle'),
    );

    expect(
      screen.getByRole('heading', { level: 2, name: rotavapContent.name }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument();
  });

  it('S04.1 AC8 shows "No access" to an approved contributor, none of the page and asks nothing', async () => {
    server.use(meHandler(approvedUser));
    const reads = countingHandler(() => HttpResponse.json(reviewSubmissionFixture));
    const { router } = renderApp(PAGE);

    expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
    expect(screen.queryByText(rotavapContent.name)).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).queryByRole('link', { name: 'Pages to review' }),
    ).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(PAGE);
    expect(reads.count).toBe(0);
  });

  it('S04.1 AC8 sends an anonymous visitor to log in', async () => {
    const { router } = renderApp(PAGE);

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(new URLSearchParams(router.state.location.search).get('next')).toBe(PAGE);
  });
});

/** `POST /api/admin/submissions/:id/approve` answering each call with `respond`; keeps the bodies. */
function approveHandler(respond: (call: number) => Response | Promise<Response>) {
  const calls: { id: string; body: unknown }[] = [];
  server.use(
    http.post(APPROVE_SUBMISSION, async ({ request, params }) => {
      calls.push({ id: String(params.id), body: await request.json() });
      return respond(calls.length);
    }),
  );
  return calls;
}

async function openPreview() {
  const rendered = renderApp(PAGE);
  await screen.findByRole('article');
  return rendered;
}

describe('Approve a page', () => {
  it('S04.2 AC1 sends the loaded version and goes to "Pages to review" with the confirmation and the public link', async () => {
    server.use(
      meHandler(adminUser),
      reviewSubmissionHandler({ ...reviewSubmissionFixture, version: 3 }),
      reviewQueueHandler({ items: reviewQueueFixture.items.slice(1) }),
    );
    const calls = approveHandler(() => HttpResponse.json(approveDecisionFixture));
    const { user, router } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pages to review' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/review');
    expect(calls).toEqual([{ id: reviewSubmissionFixture.id, body: { version: 3 } }]);
    const confirmation = screen.getByRole('status');
    expect(confirmation).toHaveTextContent('Rotary evaporator was approved and published.');
    expect(
      within(confirmation).getByRole('link', { name: 'Open the public page' }),
    ).toHaveAttribute('href', '/instruments/rotary-evaporator');
    const list = await screen.findByRole('list', { name: 'Pages to review' });
    expect(within(list).queryByRole('link', { name: 'Rotary evaporator' })).not.toBeInTheDocument();
  });

  it('S04.2 AC1 reloads the list after approving, so the approved row is gone', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    const queueReads = { count: 0 };
    server.use(
      http.get(REVIEW_QUEUE, () => {
        queueReads.count += 1;
        return HttpResponse.json(
          queueReads.count === 1
            ? reviewQueueFixture
            : { items: reviewQueueFixture.items.slice(1) },
        );
      }),
    );
    approveHandler(() => HttpResponse.json(approveDecisionFixture));
    const { user } = renderApp('/admin/review');

    const [first] = reviewQueueFixture.items as [ReviewQueueItem];
    await user.click(await screen.findByRole('link', { name: first.name }));
    await user.click(await screen.findByRole('button', { name: 'Approve' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Rotary evaporator was approved and published.',
    );
    const list = screen.getByRole('list', { name: 'Pages to review' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).queryByRole('link', { name: first.name })).not.toBeInTheDocument();
  });

  it('S04.2 AC1 shows "Approving…" and disables the decision buttons while it is sent', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    approveHandler(async () => {
      await delay('infinite');
      return HttpResponse.json(approveDecisionFixture);
    });
    const { user } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    const busy = await screen.findByRole('button', { name: 'Approving…' });
    expect(busy).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('S04.2 AC1 puts the Approve button between the submitter line and the view', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    await openPreview();

    const submitter = screen.getByText(/^Submitted by /);
    const approve = screen.getByRole('button', { name: 'Approve' });
    const article = screen.getByRole('article');
    expect(
      submitter.compareDocumentPosition(approve) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      approve.compareDocumentPosition(article) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('S04.2 AC8 shows the server\'s "already reviewed" alert with "Back to pages to review"', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    approveHandler(() =>
      errorResponse(409, 'ALREADY_REVIEWED', 'This page has already been reviewed.'),
    );
    const { user, router } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This page has already been reviewed.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(within(alert).getByRole('link', { name: 'Back to pages to review' })).toHaveAttribute(
      'href',
      '/admin/review',
    );
    expect(router.state.location.pathname).toBe(PAGE);
    expect(
      screen.getByRole('heading', { level: 2, name: rotavapContent.name }),
    ).toBeInTheDocument();
  });

  it.each(['APPROVED', 'REJECTED'] as const)(
    'S04.2 AC8 shows "This page has already been reviewed." and no Approve button for a %s page',
    async (status) => {
      server.use(
        meHandler(adminUser),
        reviewSubmissionHandler({ ...reviewSubmissionFixture, status }),
      );
      renderApp(PAGE);

      expect(await screen.findByText('This page has already been reviewed.')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to pages to review' })).toHaveAttribute(
        'href',
        '/admin/review',
      );
      expect(screen.queryByRole('button', { name: /Approve|Reject/ })).not.toBeInTheDocument();
      expect(screen.getByRole('article')).toBeInTheDocument();
    },
  );

  it('S04.2 AC9 shows the "changed" alert with "Reload the page", which loads the current version, then approving works', async () => {
    server.use(meHandler(adminUser), reviewQueueHandler({ items: [] }));
    const reads = countingHandler((call) =>
      HttpResponse.json(
        call === 1
          ? reviewSubmissionFixture
          : {
              ...reviewSubmissionFixture,
              version: 2,
              page: {
                ...reviewSubmissionFixture.page,
                content: { ...rotavapContent, description: 'Corrected description.' },
              },
            },
      ),
    );
    const calls = approveHandler((call) =>
      call === 1
        ? errorResponse(
            409,
            'SUBMISSION_CHANGED',
            'This page changed since you opened it. Review it again.',
          )
        : HttpResponse.json(approveDecisionFixture),
    );
    const { user, router } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This page changed since you opened it. Review it again.');
    expect(router.state.location.pathname).toBe(PAGE);

    await user.click(within(alert).getByRole('button', { name: 'Reload the page' }));
    expect(await screen.findByText('Corrected description.')).toBeInTheDocument();
    expect(reads.count).toBe(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/review'));
    expect(calls.map((call) => call.body)).toEqual([{ version: 1 }, { version: 2 }]);
  });

  it.each([
    [
      'offline or a network error',
      () => HttpResponse.error(),
      "Couldn't reach LabSafe. Check your connection and try again.",
    ],
    [
      'a 401',
      () => errorResponse(401, 'UNAUTHENTICATED', 'Not logged in.'),
      'Your session has ended. Log in again in another tab, then try again here.',
    ],
    ['a 403', () => errorResponse(403, 'FORBIDDEN', 'Forbidden.'), 'Only admins can review pages.'],
    [
      'a 500',
      () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'),
      'Something went wrong on our side. Try again.',
    ],
    [
      'an answer outside the contract',
      () => HttpResponse.json({ id: reviewSubmissionFixture.id, status: 'PUBLISHED' }),
      'Something went wrong on our side. Try again.',
    ],
  ])(
    'S04.2 AC14 on %s keeps the page with one alert above the decision buttons',
    async (_l, fail, text) => {
      server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
      let meReads = 0;
      server.use(
        http.get('*/api/auth/me', () => {
          meReads += 1;
          return HttpResponse.json({ user: adminUser });
        }),
      );
      approveHandler(() => fail());
      const { user, router } = await openPreview();
      const meReadsBefore = meReads;

      await user.click(screen.getByRole('button', { name: 'Approve' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(text);
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      const approve = screen.getByRole('button', { name: 'Approve' });
      expect(approve).toBeEnabled();
      expect(
        alert.compareDocumentPosition(approve) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(router.state.location.pathname).toBe(PAGE);
      expect(
        screen.getByRole('heading', { level: 2, name: rotavapContent.name }),
      ).toBeInTheDocument();
      expect(meReads).toBe(meReadsBefore);
    },
  );

  it('S04.2 AC14 clears the alert when a new decision starts', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    approveHandler(async (call) => {
      if (call === 1) return errorResponse(500, 'INTERNAL_ERROR', 'Internal server error');
      await delay('infinite');
      return HttpResponse.json(approveDecisionFixture);
    });
    const { user } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByRole('button', { name: 'Approving…' })).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

/** `POST /api/admin/submissions/:id/reject` answering each call with `respond`; keeps the bodies. */
function rejectHandler(respond: (call: number) => Response | Promise<Response>) {
  const calls: { id: string; body: unknown }[] = [];
  server.use(
    http.post(REJECT_SUBMISSION, async ({ request, params }) => {
      calls.push({ id: String(params.id), body: await request.json() });
      return respond(calls.length);
    }),
  );
  return calls;
}

const NOTE = 'The photo is blurry; add the waste step to Safe operation.';

describe('Reject a page', () => {
  it('S04.3 AC1 shows "Approve", the note field and "Reject" above the page, in that order', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    await openPreview();

    const approve = screen.getByRole('button', { name: 'Approve' });
    const note = screen.getByRole('textbox', { name: 'Note for the contributor' });
    const reject = screen.getByRole('button', { name: 'Reject' });
    const article = screen.getByRole('article');
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(approve, note)).toBe(true);
    expect(follows(note, reject)).toBe(true);
    expect(follows(reject, article)).toBe(true);
    expect(note).toHaveValue('');
  });

  it('S04.3 AC1 sends the trimmed note and goes to "Pages to review" with the confirmation and no public link', async () => {
    server.use(
      meHandler(adminUser),
      reviewSubmissionHandler(reviewSubmissionFixture),
      reviewQueueHandler({ items: reviewQueueFixture.items.slice(1) }),
    );
    const calls = rejectHandler(() => HttpResponse.json(rejectDecisionFixture));
    const { user, router } = await openPreview();

    await user.type(
      screen.getByRole('textbox', { name: 'Note for the contributor' }),
      `  ${NOTE}{Enter}Second line.  `,
    );
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pages to review' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/review');
    expect(calls).toEqual([
      { id: reviewSubmissionFixture.id, body: { note: `${NOTE}\nSecond line.` } },
    ]);
    // The list may still be loading (its own `status`): find the confirmation by its text.
    const confirmation = screen
      .getAllByRole('status')
      .find((element) =>
        element.textContent.includes(
          'Rotary evaporator was rejected. The contributor can see your note.',
        ),
      );
    expect(confirmation).toBeDefined();
    if (!confirmation) return;
    expect(
      within(confirmation).queryByRole('link', { name: 'Open the public page' }),
    ).not.toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Pages to review' });
    expect(within(list).queryByRole('link', { name: 'Rotary evaporator' })).not.toBeInTheDocument();
  });

  it('S04.3 AC1 reloads the list after rejecting, so the rejected row is gone', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    const queueReads = { count: 0 };
    server.use(
      http.get(REVIEW_QUEUE, () => {
        queueReads.count += 1;
        return HttpResponse.json(
          queueReads.count === 1
            ? reviewQueueFixture
            : { items: reviewQueueFixture.items.slice(1) },
        );
      }),
    );
    rejectHandler(() => HttpResponse.json(rejectDecisionFixture));
    const { user } = renderApp('/admin/review');

    const [first] = reviewQueueFixture.items as [ReviewQueueItem];
    await user.click(await screen.findByRole('link', { name: first.name }));
    await user.type(await screen.findByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Rotary evaporator was rejected. The contributor can see your note.',
    );
    const list = screen.getByRole('list', { name: 'Pages to review' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).queryByRole('link', { name: first.name })).not.toBeInTheDocument();
  });

  it('S04.3 AC1 shows "Rejecting…" and disables the decision buttons while it is sent', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    rejectHandler(async () => {
      await delay('infinite');
      return HttpResponse.json(rejectDecisionFixture);
    });
    const { user } = await openPreview();

    await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByRole('button', { name: 'Rejecting…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
  });

  it('S04.3 AC1 disables "Reject" while an approve is sent', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    approveHandler(async () => {
      await delay('infinite');
      return HttpResponse.json(approveDecisionFixture);
    });
    const { user } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByRole('button', { name: 'Approving…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();
  });

  it.each([
    ['an empty note', ''],
    ['a note of only spaces', '   '],
  ])(
    'S04.3 AC2 refuses %s without sending, shows the message next to the field and focuses it',
    async (_l, typed) => {
      server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
      const calls = rejectHandler(() => HttpResponse.json(rejectDecisionFixture));
      const { user, router } = await openPreview();
      const note = screen.getByRole('textbox', { name: 'Note for the contributor' });

      if (typed) await user.type(note, typed);
      await user.click(screen.getByRole('button', { name: 'Reject' }));

      expect(await screen.findByText('Enter a note for the contributor')).toBeInTheDocument();
      expect(note).toHaveAccessibleDescription('Enter a note for the contributor');
      expect(note).toHaveAttribute('aria-invalid', 'true');
      expect(note).toHaveFocus();
      expect(calls).toEqual([]);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe(PAGE);
    },
  );

  it('S04.3 AC2 refuses a note over 1000 characters without sending', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    const calls = rejectHandler(() => HttpResponse.json(rejectDecisionFixture));
    const { user } = await openPreview();
    const note = screen.getByRole('textbox', { name: 'Note for the contributor' });

    await user.click(note);
    await user.paste('x'.repeat(1001));
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByText('The note must be at most 1000 characters')).toBeInTheDocument();
    expect(note).toHaveFocus();
    expect(calls).toEqual([]);
  });

  it('S04.3 AC2 shows a server 400 for the note next to the field, focused, with no alert', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    rejectHandler(() =>
      HttpResponse.json(
        {
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'Validation failed',
          fields: [{ path: 'note', message: 'The note must be at most 1000 characters' }],
        },
        { status: 400 },
      ),
    );
    const { user, router } = await openPreview();
    const note = screen.getByRole('textbox', { name: 'Note for the contributor' });

    await user.type(note, NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByText('The note must be at most 1000 characters')).toBeInTheDocument();
    expect(note).toHaveAccessibleDescription('The note must be at most 1000 characters');
    await waitFor(() => expect(note).toHaveFocus());
    expect(note).toHaveValue(NOTE);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled();
    expect(router.state.location.pathname).toBe(PAGE);
  });

  it('S04.3 AC2 does not check the note when approving', async () => {
    server.use(
      meHandler(adminUser),
      reviewSubmissionHandler(reviewSubmissionFixture),
      reviewQueueHandler({ items: [] }),
    );
    const calls = approveHandler(() => HttpResponse.json(approveDecisionFixture));
    const { user, router } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/review'));
    expect(calls).toHaveLength(1);
  });

  it('S04.3 AC3 shows the server\'s "already reviewed" alert with "Back to pages to review"', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    rejectHandler(() =>
      errorResponse(409, 'ALREADY_REVIEWED', 'This page has already been reviewed.'),
    );
    const { user, router } = await openPreview();

    await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This page has already been reviewed.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(within(alert).getByRole('link', { name: 'Back to pages to review' })).toHaveAttribute(
      'href',
      '/admin/review',
    );
    expect(router.state.location.pathname).toBe(PAGE);
    expect(screen.getByRole('textbox', { name: 'Note for the contributor' })).toHaveValue(NOTE);
  });

  it.each([
    [
      'offline or a network error',
      () => HttpResponse.error(),
      "Couldn't reach LabSafe. Check your connection and try again.",
    ],
    [
      'a 401',
      () => errorResponse(401, 'UNAUTHENTICATED', 'Not logged in.'),
      'Your session has ended. Log in again in another tab, then try again here.',
    ],
    ['a 403', () => errorResponse(403, 'FORBIDDEN', 'Forbidden.'), 'Only admins can review pages.'],
    [
      'a 400 without a note field',
      () => errorResponse(400, 'VALIDATION_FAILED', 'Validation failed'),
      'Something went wrong on our side. Try again.',
    ],
    [
      'a 500',
      () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'),
      'Something went wrong on our side. Try again.',
    ],
    [
      'an answer outside the contract',
      () => HttpResponse.json({ id: reviewSubmissionFixture.id, status: 'DISCARDED' }),
      'Something went wrong on our side. Try again.',
    ],
  ])(
    'S04.3 AC3 on %s keeps the page and the note with one alert above the decision buttons',
    async (_l, fail, text) => {
      server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
      let meReads = 0;
      server.use(
        http.get('*/api/auth/me', () => {
          meReads += 1;
          return HttpResponse.json({ user: adminUser });
        }),
      );
      rejectHandler(() => fail());
      const { user, router } = await openPreview();
      const meReadsBefore = meReads;

      await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
      await user.click(screen.getByRole('button', { name: 'Reject' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(text);
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      const approve = screen.getByRole('button', { name: 'Approve' });
      const reject = screen.getByRole('button', { name: 'Reject' });
      expect(reject).toBeEnabled();
      expect(approve).toBeEnabled();
      expect(
        alert.compareDocumentPosition(approve) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(screen.getByRole('textbox', { name: 'Note for the contributor' })).toHaveValue(NOTE);
      expect(router.state.location.pathname).toBe(PAGE);
      expect(
        screen.getByRole('heading', { level: 2, name: rotavapContent.name }),
      ).toBeInTheDocument();
      expect(meReads).toBe(meReadsBefore);
    },
  );

  it('S04.3 AC3 keeps one alert at a time: a failed approve, then a failed reject', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    approveHandler(() => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'));
    rejectHandler(() => errorResponse(403, 'FORBIDDEN', 'Forbidden.'));
    const { user } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Try again.',
    );
    await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Only admins can review pages.'),
    );
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Something went wrong on our side. Try again.',
      ),
    );
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('S04.3 AC3 clears the alert when a reject starts', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    approveHandler(() => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'));
    rejectHandler(async () => {
      await delay('infinite');
      return HttpResponse.json(rejectDecisionFixture);
    });
    const { user } = await openPreview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByRole('button', { name: 'Rejecting…' })).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('S04.3 AC3 shows no note field or Reject for a page no longer pending', async () => {
    server.use(
      meHandler(adminUser),
      reviewSubmissionHandler({ ...reviewSubmissionFixture, status: 'REJECTED' }),
    );
    renderApp(PAGE);

    expect(await screen.findByText('This page has already been reviewed.')).toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Note for the contributor' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });
});

/** A pending update of the published "Rotary evaporator": new Safe operation text, a new photo. */
const UPDATE_SAFE_OPERATION = 'Start the rotation, then lower the flask into the bath.';
const UPDATE_PHOTO_ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const updateFixture = ReviewSubmission.parse({
  ...reviewSubmissionFixture,
  kind: 'UPDATE',
  liveSlug: publishedPageFixture.slug,
  page: {
    ...rotavapDisplay,
    content: { ...rotavapContent, safeOperation: UPDATE_SAFE_OPERATION, photoId: UPDATE_PHOTO_ID },
  },
});

/** The public answer once the update is approved: its content, approved today by `adminUser`. */
const approvedUpdatePage = PublishedSafetyPage.parse({
  slug: publishedPageFixture.slug,
  page: { ...updateFixture.page, lastApproved: publishedPageFixture.page.lastApproved },
});

/** Counts the reads of `GET /api/instruments/:slug`, answering each with `respond`. */
function countingLiveHandler(respond: (call: number) => Response | Promise<Response>) {
  const reads = { count: 0 };
  server.use(
    http.get(INSTRUMENT, () => {
      reads.count += 1;
      return respond(reads.count);
    }),
  );
  return reads;
}

describe('Review an update', () => {
  it('S05.2 AC2 shows h1 "Review an update", the submitter, the decision panel and the update', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(updateFixture));
    renderApp(PAGE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Review an update' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByText(
        (_text, element) =>
          element?.tagName === 'P' &&
          element.textContent === `Submitted by ${approvedUser.name} on 23 Nov 2026`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    const update = screen.getByRole('region', { name: 'Update' });
    expect(within(update).getByText(UPDATE_SAFE_OPERATION)).toBeInTheDocument();
    expect(
      within(update).getByRole('img', { name: `Photo of ${rotavapContent.name}` }),
    ).toHaveAttribute('src', expect.stringContaining(UPDATE_PHOTO_ID) as string);
    expect(screen.getByRole('button', { name: 'Show the live version' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Live version' })).not.toBeInTheDocument();
  });

  it('S05.2 AC2 asks nothing for the live version until "Show the live version" is pressed', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(updateFixture));
    const reads = countingLiveHandler(() => HttpResponse.json(publishedPageFixture));
    renderApp(PAGE);

    expect(await screen.findByRole('region', { name: 'Update' })).toBeInTheDocument();
    expect(reads.count).toBe(0);
  });

  it('S05.2 AC2 shows the live version next to the update and "Hide the live version" removes it', async () => {
    server.use(
      meHandler(adminUser),
      reviewSubmissionHandler(updateFixture),
      publishedPageHandler(publishedPageFixture),
    );
    const { user } = renderApp(PAGE);

    await user.click(await screen.findByRole('button', { name: 'Show the live version' }));

    const live = await screen.findByRole('region', { name: 'Live version' });
    expect(await within(live).findByText(rotavapContent.safeOperation)).toBeInTheDocument();
    expect(within(live).queryByText(UPDATE_SAFE_OPERATION)).not.toBeInTheDocument();
    expect(
      within(live).getByRole('img', { name: `Photo of ${rotavapContent.name}` }),
    ).toHaveAttribute('src', expect.stringContaining(rotavapContent.photoId) as string);
    expect(
      within(live).getByRole('heading', { level: 2, name: rotavapContent.name }),
    ).toBeVisible();
    const lastLine = within(live).getByText(
      (_text, element) =>
        element?.tagName === 'P' &&
        element.textContent === `Last approved 26 Nov 2026 by ${adminUser.name}`,
    );
    expect(within(live).getByRole('article').lastElementChild).toBe(lastLine);
    const update = screen.getByRole('region', { name: 'Update' });
    expect(within(update).getByText(UPDATE_SAFE_OPERATION)).toBeInTheDocument();
    expect(within(update).queryByText(/Last approved/)).not.toBeInTheDocument();
    // Side by side from 1024 px, one under the other below.
    expect(update.parentElement).toBe(live.parentElement);
    expect(update.parentElement).toHaveClass('lg:grid-cols-2');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Hide the live version' }));

    expect(screen.queryByRole('region', { name: 'Live version' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Update' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show the live version' })).toBeInTheDocument();
  });

  it('S05.2 AC2 keeps h1 "Review a new page" and no "Show the live version" for a new page', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(reviewSubmissionFixture));
    renderApp(PAGE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Review a new page' }),
    ).toBeInTheDocument();
    await screen.findByRole('article');
    expect(screen.queryByRole('button', { name: /live version/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Review an update' })).not.toBeInTheDocument();
  });

  it('S05.2 AC2 shows status "Loading the live version…" while the live version loads', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(updateFixture));
    countingLiveHandler(async () => {
      await delay('infinite');
      return HttpResponse.json(publishedPageFixture);
    });
    const { user } = renderApp(PAGE);

    await user.click(await screen.findByRole('button', { name: 'Show the live version' }));

    const live = screen.getByRole('region', { name: 'Live version' });
    expect(within(live).getByRole('status')).toHaveTextContent('Loading the live version…');
    expect(within(live).queryByRole('article')).not.toBeInTheDocument();
  });

  it.each([
    ['a 500', () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')],
    ['a network failure', () => HttpResponse.error()],
  ])(
    'S05.2 AC2 shows alert "Couldn\'t load the live version, try again." with Retry after %s',
    async (_label, fail) => {
      server.use(meHandler(adminUser), reviewSubmissionHandler(updateFixture));
      const reads = countingLiveHandler((call) =>
        call === 1 ? fail() : HttpResponse.json(publishedPageFixture),
      );
      const { user } = renderApp(PAGE);

      await user.click(await screen.findByRole('button', { name: 'Show the live version' }));

      const live = screen.getByRole('region', { name: 'Live version' });
      expect(await within(live).findByRole('alert')).toHaveTextContent(
        "Couldn't load the live version, try again.",
      );
      // The update and the decision panel stay.
      expect(
        within(screen.getByRole('region', { name: 'Update' })).getByRole('article'),
      ).toBeVisible();
      expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();

      await user.click(within(live).getByRole('button', { name: 'Retry' }));

      expect(await within(live).findByText(rotavapContent.safeOperation)).toBeInTheDocument();
      expect(within(live).queryByRole('alert')).not.toBeInTheDocument();
      expect(reads.count).toBe(2);
    },
  );

  it('S05.2 AC2 says "The live version is no longer available." on a 404', async () => {
    server.use(meHandler(adminUser), reviewSubmissionHandler(updateFixture));
    countingLiveHandler(() => errorResponse(404, 'NOT_FOUND', 'Not found.'));
    const { user } = renderApp(PAGE);

    await user.click(await screen.findByRole('button', { name: 'Show the live version' }));

    const live = screen.getByRole('region', { name: 'Live version' });
    expect(
      await within(live).findByText('The live version is no longer available.'),
    ).toBeInTheDocument();
    expect(within(live).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(live).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument();
  });
});

describe('Approve an update', () => {
  it('S05.2 AC7 shows the new version, not the cached live one, when the admin follows the public link', async () => {
    server.use(
      meHandler(adminUser),
      reviewSubmissionHandler(updateFixture),
      reviewQueueHandler({ items: reviewQueueFixture.items.slice(1) }),
    );
    const approved = { done: false };
    // After the approval the public page answers slowly, so an old cached copy would show first.
    const reads = countingLiveHandler(async () => {
      if (!approved.done) return HttpResponse.json(publishedPageFixture);
      await delay(100);
      return HttpResponse.json(approvedUpdatePage);
    });
    approveHandler(() => {
      approved.done = true;
      return HttpResponse.json(approveDecisionFixture);
    });
    const { user, router } = renderApp(PAGE);

    await user.click(await screen.findByRole('button', { name: 'Show the live version' }));
    const live = await screen.findByRole('region', { name: 'Live version' });
    expect(await within(live).findByText(rotavapContent.safeOperation)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    const confirmation = await screen.findByText('Rotary evaporator was approved and published.');
    await user.click(
      within(confirmation.closest('[role="status"]') as HTMLElement).getByRole('link', {
        name: 'Open the public page',
      }),
    );

    expect(router.state.location.pathname).toBe('/instruments/rotary-evaporator');
    // At once, with no old page in between.
    expect(screen.getByText(UPDATE_SAFE_OPERATION)).toBeInTheDocument();
    expect(screen.queryByText(rotavapContent.safeOperation)).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: `Photo of ${rotavapContent.name}` })).toHaveAttribute(
      'src',
      expect.stringContaining(UPDATE_PHOTO_ID) as string,
    );
    // Read before the approval and again after it.
    expect(reads.count).toBeGreaterThanOrEqual(2);
  });

  it('S05.2 AC7 does not reload the public page after a rejection', async () => {
    server.use(
      meHandler(adminUser),
      reviewSubmissionHandler(updateFixture),
      reviewQueueHandler({ items: reviewQueueFixture.items.slice(1) }),
      http.post(REJECT_SUBMISSION, () => HttpResponse.json(rejectDecisionFixture)),
    );
    const reads = countingLiveHandler(() => HttpResponse.json(publishedPageFixture));
    const { user } = renderApp(PAGE);

    await user.click(await screen.findByRole('button', { name: 'Show the live version' }));
    expect(await screen.findByText(rotavapContent.safeOperation)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Note for the contributor'), 'Add the bath temperature.');
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pages to review' }),
    ).toBeInTheDocument();
    expect(reads.count).toBe(1);
  });
});

const CHANGED_MESSAGE = 'This page changed since you opened it. Review it again.';
const RELOAD_FAILED_TEXT =
  "Couldn't load the current version of this page. Check your connection and try again.";
const CHANGED_SAFE_OPERATION = 'Lower the flask first, then start the rotation slowly.';
/** The update as the author changed it after the admin opened it: version 2. */
const changedUpdateFixture = ReviewSubmission.parse({
  ...updateFixture,
  version: 2,
  page: {
    ...updateFixture.page,
    content: { ...updateFixture.page.content, safeOperation: CHANGED_SAFE_OPERATION },
  },
});

/**
 * Opens the update's preview with the live version shown, presses "Approve" (answered 409
 * `SUBMISSION_CHANGED`, then 200) and returns the "changed" alert. Reads after the first answer
 * with `reload(call)`.
 */
async function openChangedUpdate(reload: (call: number) => Response | Promise<Response>) {
  server.use(
    meHandler(adminUser),
    reviewQueueHandler({ items: [] }),
    publishedPageHandler(publishedPageFixture),
  );
  const reads = countingHandler((call) =>
    call === 1 ? HttpResponse.json(updateFixture) : reload(call),
  );
  const calls = approveHandler((call) =>
    call === 1
      ? errorResponse(409, 'SUBMISSION_CHANGED', CHANGED_MESSAGE)
      : HttpResponse.json(approveDecisionFixture),
  );
  const rendered = renderApp(PAGE);
  await rendered.user.click(await screen.findByRole('button', { name: 'Show the live version' }));
  expect(
    await within(screen.getByRole('region', { name: 'Live version' })).findByText(
      rotavapContent.safeOperation,
    ),
  ).toBeInTheDocument();
  await rendered.user.click(screen.getByRole('button', { name: 'Approve' }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(CHANGED_MESSAGE);
  return { ...rendered, reads, calls, alert };
}

/** Nothing of the old preview is on screen: no decision buttons, no update, no live version. */
function expectNoPreview() {
  expect(screen.queryByRole('button', { name: /Approve|Reject/ })).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Note for the contributor')).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Update' })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Live version' })).not.toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(screen.queryByText(UPDATE_SAFE_OPERATION)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /live version/ })).not.toBeInTheDocument();
  expect(screen.queryByText(/Submitted by/)).not.toBeInTheDocument();
}

describe('Reload a changed update', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
    focusManager.setFocused(undefined);
  });

  it('S05.2 AC10 shows status "Loading…" and no old preview while "Reload the page" runs', async () => {
    const { user, alert } = await openChangedUpdate(async () => {
      await delay('infinite');
      return HttpResponse.json(changedUpdateFixture);
    });

    await user.click(within(alert).getByRole('button', { name: 'Reload the page' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    expectNoPreview();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Review an update' })).toBeInTheDocument();
  });

  it.each([
    ['a network failure', () => HttpResponse.error()],
    ['a 500', () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')],
  ])(
    'S05.2 AC10 a reload that fails with %s hides the old preview and shows the message with "Try again"',
    async (_label, fail) => {
      const { user, alert } = await openChangedUpdate(() => fail());

      await user.click(within(alert).getByRole('button', { name: 'Reload the page' }));

      const failed = await screen.findByRole('alert');
      expect(failed).toHaveTextContent(RELOAD_FAILED_TEXT);
      expect(failed).not.toHaveTextContent(CHANGED_MESSAGE);
      expect(within(failed).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expectNoPreview();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 1, name: 'Review an update' }),
      ).toBeInTheDocument();
    },
  );

  it('S05.2 AC10 a reload while offline fails at once instead of waiting for the connection', async () => {
    const { user, alert } = await openChangedUpdate(() => HttpResponse.error());
    act(() => onlineManager.setOnline(false));

    await user.click(within(alert).getByRole('button', { name: 'Reload the page' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(RELOAD_FAILED_TEXT);
    expectNoPreview();
  });

  it('S05.2 AC10 "Try again" shows the changed page with its new version and "Approve" publishes it', async () => {
    const { user, alert, reads, calls, router } = await openChangedUpdate((call) =>
      call === 2 ? HttpResponse.error() : HttpResponse.json(changedUpdateFixture),
    );

    await user.click(within(alert).getByRole('button', { name: 'Reload the page' }));
    const failed = await screen.findByRole('alert');
    expect(failed).toHaveTextContent(RELOAD_FAILED_TEXT);

    await user.click(within(failed).getByRole('button', { name: 'Try again' }));

    const update = await screen.findByRole('region', { name: 'Update' });
    expect(within(update).getByText(CHANGED_SAFE_OPERATION)).toBeInTheDocument();
    expect(screen.queryByText(UPDATE_SAFE_OPERATION)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(reads.count).toBe(3);

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/review'));
    expect(calls.map((call) => call.body)).toEqual([{ version: 1 }, { version: 2 }]);
  });

  it('S05.2 AC10 a failed background refresh after a successful reload still keeps the preview', async () => {
    const { user, alert, reads, queryClient } = await openChangedUpdate((call) =>
      call === 2 ? HttpResponse.json(changedUpdateFixture) : HttpResponse.error(),
    );

    await user.click(within(alert).getByRole('button', { name: 'Reload the page' }));
    expect(await screen.findByText(CHANGED_SAFE_OPERATION)).toBeInTheDocument();

    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(reads.count).toBe(3));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(screen.getByText(CHANGED_SAFE_OPERATION)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

const PAGE_DELETED_TEXT = 'This page no longer exists. It may have been deleted.';
const UPDATE_PAGE = `/admin/review/${updateFixture.id}`;

/** Opens the pending update's preview, then the page is deleted: every decision answers 404. */
async function openPreviewOfDeletedPage() {
  server.use(meHandler(adminUser), reviewSubmissionHandler(updateFixture));
  const approvals = approveHandler(() => errorResponse(404, 'NOT_FOUND', 'Not found.'));
  const rejections = rejectHandler(() => errorResponse(404, 'NOT_FOUND', 'Not found.'));
  const rendered = renderApp(UPDATE_PAGE);
  await screen.findByRole('heading', { level: 1, name: 'Review an update' });
  await screen.findByRole('article');
  return { ...rendered, approvals, rejections };
}

function expectDeletedAlert() {
  const alerts = screen.getAllByRole('alert');
  expect(alerts).toHaveLength(1);
  const [alert] = alerts;
  expect(alert).toHaveTextContent(PAGE_DELETED_TEXT);
  expect(within(alert!).getByRole('link', { name: 'Back to pages to review' })).toHaveAttribute(
    'href',
    '/admin/review',
  );
}

describe('A page deleted while its update is open', () => {
  it('S05.3 AC5 "Approve" on a preview opened before the deletion shows "This page no longer exists." with "Back to pages to review"', async () => {
    const { user, router, approvals } = await openPreviewOfDeletedPage();

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await screen.findByText(PAGE_DELETED_TEXT);
    expectDeletedAlert();
    expect(approvals).toHaveLength(1);
    expect(router.state.location.pathname).toBe(UPDATE_PAGE);
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
  });

  it('S05.3 AC5 "Reject" on a preview opened before the deletion shows "This page no longer exists." and keeps the note', async () => {
    const { user, router, rejections } = await openPreviewOfDeletedPage();

    await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    await screen.findByText(PAGE_DELETED_TEXT);
    expectDeletedAlert();
    expect(rejections).toHaveLength(1);
    expect(router.state.location.pathname).toBe(UPDATE_PAGE);
    expect(screen.getByRole('textbox', { name: 'Note for the contributor' })).toHaveValue(NOTE);
  });

  it('S05.3 AC5 "Back to pages to review" opens the list after a 404 decision', async () => {
    server.use(reviewQueueHandler({ items: [] }));
    const { user, router } = await openPreviewOfDeletedPage();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(await screen.findByRole('link', { name: 'Back to pages to review' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pages to review' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/review');
  });
});

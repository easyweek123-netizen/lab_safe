import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ADMIN_DELETION_REQUEST,
  ADMIN_INSTRUMENT,
  adminUser,
  approvedUser,
  deletedInstrumentFixture,
  deletionRequestQueueItem,
  deletionRequestReviewFixture,
  deletionRequestReviewHandler,
  errorResponse,
  meHandler,
  REJECT_DELETION_REQUEST,
  rejectDeletionRequestDecisionFixture,
  REVIEW_QUEUE,
  reviewQueueFixture,
  reviewQueueHandler,
  rotavapContent,
  server,
} from '../../test/msw';
import { renderApp } from '../../test/render';

const PAGE = `/admin/deletion-requests/${deletionRequestReviewFixture.id}`;
const UNKNOWN = '/admin/deletion-requests/6b5a4c3d-2e1f-4a0b-9c8d-7e6f5a4b3cff';
const NAME = rotavapContent.name;
const NOTE = 'The rotary evaporator is still in room 1.01.';
const PAGE_DELETED_TEXT = 'This page no longer exists. It may have been deleted.';

/** Counts the reads of `GET /api/admin/deletion-requests/:id`, answering each with `respond`. */
function countingHandler(respond: (call: number) => Response | Promise<Response>) {
  const reads = { count: 0 };
  server.use(
    http.get(ADMIN_DELETION_REQUEST, () => {
      reads.count += 1;
      return respond(reads.count);
    }),
  );
  return reads;
}

/** `POST …/reject` answering each call with `respond`; keeps the ids and bodies. */
function rejectHandler(respond: (call: number) => Response | Promise<Response>) {
  const calls: { id: string; body: unknown }[] = [];
  server.use(
    http.post(REJECT_DELETION_REQUEST, async ({ request, params }) => {
      calls.push({ id: String(params.id), body: await request.json() });
      return respond(calls.length);
    }),
  );
  return calls;
}

/** `DELETE /api/admin/instruments/:slug` answering with `respond`; keeps the slugs. */
function deleteHandler(respond: () => Response | Promise<Response>) {
  const slugs: string[] = [];
  server.use(
    http.delete(ADMIN_INSTRUMENT, ({ params }) => {
      slugs.push(String(params.slug));
      return respond();
    }),
  );
  return slugs;
}

async function openRequest() {
  server.use(meHandler(adminUser), deletionRequestReviewHandler(deletionRequestReviewFixture));
  const rendered = renderApp(PAGE);
  await screen.findByRole('article');
  return rendered;
}

/** The `status` with `text`; the queue may still show its own loading `status`. */
async function findStatusWith(text: string) {
  await waitFor(() =>
    expect(
      screen.getAllByRole('status').some((element) => element.textContent.includes(text)),
    ).toBe(true),
  );
}

describe('Review a deletion request', () => {
  afterEach(() => {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
  });

  it('S05.4 AC4 opens the request from "Pages to review" and shows h1, requester, the live page, "Delete page", the note and "Reject request"', async () => {
    server.use(
      meHandler(adminUser),
      reviewQueueHandler({ items: [...reviewQueueFixture.items, deletionRequestQueueItem] }),
      deletionRequestReviewHandler(deletionRequestReviewFixture),
    );
    const { user, router } = renderApp('/admin/review');

    const list = await screen.findByRole('list', { name: 'Pages to review' });
    const row = within(list)
      .getAllByRole('listitem')
      .find((item) => item.textContent.includes('Deletion request'));
    expect(row).toBeDefined();
    if (!row) return;
    await user.click(within(row).getByRole('link', { name: NAME }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Review a deletion request' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(PAGE);
    expect(
      screen.getByText(
        (_text, element) =>
          element?.tagName === 'P' &&
          element.textContent === `Requested by ${approvedUser.name} on 28 Nov 2026`,
      ),
    ).toBeInTheDocument();
    const article = await screen.findByRole('article');
    expect(within(article).getByRole('heading', { level: 2, name: NAME })).toBeInTheDocument();
    expect(article).toHaveTextContent(`Last approved 26 Nov 2026 by ${adminUser.name}`);
    expect(screen.getByRole('img', { name: `Photo of ${NAME}` })).toHaveAttribute(
      'src',
      expect.stringContaining(rotavapContent.photoId) as string,
    );
    const decision = screen.getByRole('region', { name: 'Decision' });
    expect(within(decision).getByRole('button', { name: 'Delete page' })).toBeEnabled();
    expect(within(decision).getByRole('textbox', { name: 'Note for the contributor' })).toHaveValue(
      '',
    );
    expect(within(decision).getByRole('button', { name: 'Reject request' })).toBeEnabled();
    // The actions come after the live page, so its first screen is the public page's.
    expect(
      article.compareDocumentPosition(decision) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('S05.4 AC4 shows status "Loading…" while the request loads', async () => {
    server.use(meHandler(adminUser));
    countingHandler(async () => {
      await delay('infinite');
      return HttpResponse.json(deletionRequestReviewFixture);
    });
    renderApp(PAGE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Review a deletion request' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete page' })).not.toBeInTheDocument();
  });

  it('S05.4 AC4 shows "Page not found" for an unknown id', async () => {
    server.use(meHandler(adminUser), deletionRequestReviewHandler(deletionRequestReviewFixture));
    renderApp(UNKNOWN);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Review a deletion request' }),
    ).not.toBeInTheDocument();
  });

  it('S05.4 AC4 shows "Page not found" for a malformed id without asking the server', async () => {
    server.use(meHandler(adminUser));
    const reads = countingHandler(() =>
      errorResponse(400, 'VALIDATION_FAILED', 'Validation failed'),
    );
    renderApp('/admin/deletion-requests/not-a-uuid');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    await act(() => delay(20));
    expect(reads.count).toBe(0);
  });

  it('S05.4 AC4 shows the alert "Couldn\'t load this request, try again." and "Retry" loads it', async () => {
    server.use(meHandler(adminUser));
    const reads = countingHandler((call) =>
      call === 1
        ? errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')
        : HttpResponse.json(deletionRequestReviewFixture),
    );
    const { user } = renderApp(PAGE);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't load this request, try again.",
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Review a deletion request' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { level: 2, name: NAME })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(reads.count).toBe(2);
  });

  it('S05.4 AC4 keeps the request when a background refresh fails', async () => {
    server.use(meHandler(adminUser));
    const reads = countingHandler((call) =>
      call === 1
        ? HttpResponse.json(deletionRequestReviewFixture)
        : errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'),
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
        queryClient.getQueryState(['admin-deletion-requests', deletionRequestReviewFixture.id])
          ?.fetchStatus,
      ).toBe('idle'),
    );

    expect(screen.getByRole('heading', { level: 2, name: NAME })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject request' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('S05.4 AC4 shows "Page not found" once a refresh answers 404, as the page was deleted', async () => {
    server.use(meHandler(adminUser));
    const reads = countingHandler((call) =>
      call === 1
        ? HttpResponse.json(deletionRequestReviewFixture)
        : errorResponse(404, 'NOT_FOUND', 'Not found.'),
    );
    renderApp(PAGE);
    expect(await screen.findByRole('article')).toBeInTheDocument();

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(reads.count).toBe(2));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete page' })).not.toBeInTheDocument();
  });

  it('S05.4 AC4 says "This request has already been reviewed." and shows no actions for a rejected request', async () => {
    server.use(
      meHandler(adminUser),
      deletionRequestReviewHandler({ ...deletionRequestReviewFixture, status: 'REJECTED' }),
    );
    renderApp(PAGE);

    expect(await screen.findByText('This request has already been reviewed.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to pages to review' })).toHaveAttribute(
      'href',
      '/admin/review',
    );
    expect(screen.getByRole('heading', { level: 2, name: NAME })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete page' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Note for the contributor' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject request' })).not.toBeInTheDocument();
  });

  it('S05.4 AC4 shows "No access" to an approved contributor and asks nothing', async () => {
    server.use(meHandler(approvedUser));
    const reads = countingHandler(() => HttpResponse.json(deletionRequestReviewFixture));
    const { router } = renderApp(PAGE);

    expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
    expect(screen.queryByText(NAME)).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(PAGE);
    expect(reads.count).toBe(0);
  });

  it('S05.4 AC4 sends an anonymous visitor to log in', async () => {
    const { router } = renderApp(PAGE);

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(new URLSearchParams(router.state.location.search).get('next')).toBe(PAGE);
  });
});

describe('Reject a deletion request', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('S05.4 AC5 refuses an empty note with "Enter a note for the contributor" next to the field and sends nothing', async () => {
    const calls = rejectHandler(() => HttpResponse.json(rejectDeletionRequestDecisionFixture));
    const { user, router } = await openRequest();

    const field = screen.getByRole('textbox', { name: 'Note for the contributor' });
    await user.type(field, '   ');
    await user.click(screen.getByRole('button', { name: 'Reject request' }));

    expect(await screen.findByText('Enter a note for the contributor')).toBeInTheDocument();
    expect(field).toHaveAccessibleDescription('Enter a note for the contributor');
    expect(field).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
    expect(router.state.location.pathname).toBe(PAGE);
  });

  it('S05.4 AC5 refuses a note over 1000 characters without sending', async () => {
    const calls = rejectHandler(() => HttpResponse.json(rejectDeletionRequestDecisionFixture));
    const { user } = await openRequest();

    const field = screen.getByRole('textbox', { name: 'Note for the contributor' });
    await user.click(field);
    await user.paste('x'.repeat(1001));
    await user.click(screen.getByRole('button', { name: 'Reject request' }));

    expect(await screen.findByText('The note must be at most 1000 characters')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('S05.4 AC5 sends the trimmed note and goes to "Pages to review" with the confirmation, the request gone', async () => {
    const queueReads = { count: 0 };
    server.use(
      http.get(REVIEW_QUEUE, () => {
        queueReads.count += 1;
        return HttpResponse.json({ items: reviewQueueFixture.items });
      }),
    );
    const calls = rejectHandler(() => HttpResponse.json(rejectDeletionRequestDecisionFixture));
    const { user, router } = await openRequest();

    await user.type(
      screen.getByRole('textbox', { name: 'Note for the contributor' }),
      `  ${NOTE}{Enter}Second line.  `,
    );
    await user.click(screen.getByRole('button', { name: 'Reject request' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pages to review' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/review');
    expect(calls).toEqual([
      { id: deletionRequestReviewFixture.id, body: { note: `${NOTE}\nSecond line.` } },
    ]);
    await findStatusWith(`The deletion request for ${NAME} was rejected.`);
    expect(screen.queryByRole('link', { name: 'Open the public page' })).not.toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Pages to review' });
    expect(within(list).queryByText('Deletion request')).not.toBeInTheDocument();
    expect(queueReads.count).toBeGreaterThanOrEqual(1);
  });

  it('S05.4 AC5 reloads the queue after rejecting, so the request row is gone', async () => {
    server.use(meHandler(adminUser), deletionRequestReviewHandler(deletionRequestReviewFixture));
    const queueReads = { count: 0 };
    server.use(
      http.get(REVIEW_QUEUE, () => {
        queueReads.count += 1;
        return HttpResponse.json({
          items:
            queueReads.count === 1
              ? [...reviewQueueFixture.items, deletionRequestQueueItem]
              : reviewQueueFixture.items,
        });
      }),
    );
    rejectHandler(() => HttpResponse.json(rejectDeletionRequestDecisionFixture));
    const { user } = renderApp('/admin/review');

    const list = await screen.findByRole('list', { name: 'Pages to review' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    // The fixture queue also has the new page "Rotary evaporator"; the request is the last row.
    const requestLink = within(list).getAllByRole('link', { name: NAME }).at(-1);
    expect(requestLink).toHaveAttribute('href', PAGE);
    if (!requestLink) return;
    await user.click(requestLink);
    await user.type(await screen.findByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject request' }));

    await findStatusWith(`The deletion request for ${NAME} was rejected.`);
    const reloaded = screen.getByRole('list', { name: 'Pages to review' });
    await waitFor(() => expect(within(reloaded).getAllByRole('listitem')).toHaveLength(3));
    expect(within(reloaded).queryByText('Deletion request')).not.toBeInTheDocument();
    expect(queueReads.count).toBeGreaterThanOrEqual(2);
  });

  it('S05.4 AC5 shows "Rejecting…" and disables "Reject request" while it is sent', async () => {
    rejectHandler(async () => {
      await delay('infinite');
      return HttpResponse.json(rejectDeletionRequestDecisionFixture);
    });
    const { user } = await openRequest();

    await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject request' }));

    expect(await screen.findByRole('button', { name: 'Rejecting…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Reject request' })).not.toBeInTheDocument();
  });

  it('S05.4 AC5 shows a server 400 for the note next to the field, focused, with no alert', async () => {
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
    const { user } = await openRequest();

    const field = screen.getByRole('textbox', { name: 'Note for the contributor' });
    await user.type(field, NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject request' }));

    expect(await screen.findByText('The note must be at most 1000 characters')).toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    [
      'offline',
      () => HttpResponse.error(),
      "Couldn't reach LabSafe. Check your connection and try again.",
    ],
    [
      'a 401',
      () => errorResponse(401, 'UNAUTHENTICATED', 'Not logged in.'),
      'Your session has ended. Log in again in another tab, then try again here.',
    ],
    [
      'a 403',
      () => errorResponse(403, 'FORBIDDEN', 'Only admins can review deletion requests.'),
      'Only admins can review deletion requests.',
    ],
    [
      'a 409',
      () => errorResponse(409, 'ALREADY_REVIEWED', 'This request has already been reviewed.'),
      'This request has already been reviewed.',
    ],
    ['a 404', () => errorResponse(404, 'NOT_FOUND', 'Not found.'), PAGE_DELETED_TEXT],
    [
      'a 500',
      () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'),
      'Something went wrong on our side. Try again.',
    ],
  ])(
    'S05.4 AC10 a reject that fails with %s shows one alert and changes nothing else',
    async (_l, fail, text) => {
      const calls = rejectHandler(() => fail());
      const { user, router } = await openRequest();

      await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
      await user.click(screen.getByRole('button', { name: 'Reject request' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(text);
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(calls).toHaveLength(1);
      expect(router.state.location.pathname).toBe(PAGE);
      expect(screen.getByRole('textbox', { name: 'Note for the contributor' })).toHaveValue(NOTE);
      expect(screen.getByRole('button', { name: 'Reject request' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Delete page' })).toBeEnabled();
      expect(screen.getByRole('heading', { level: 2, name: NAME })).toBeInTheDocument();
    },
  );

  it('S05.4 AC10 a reject while offline fails at once instead of waiting for the connection', async () => {
    const calls = rejectHandler(() => HttpResponse.error());
    const { user } = await openRequest();
    act(() => onlineManager.setOnline(false));

    await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject request' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't reach LabSafe. Check your connection and try again.",
    );
    expect(calls).toHaveLength(1);
  });

  it('S05.4 AC10 drops the alert when the reject runs again', async () => {
    rejectHandler((call) =>
      call === 1
        ? errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')
        : new Promise<Response>(() => undefined),
    );
    const { user } = await openRequest();

    await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
    await user.click(screen.getByRole('button', { name: 'Reject request' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reject request' }));
    expect(await screen.findByRole('button', { name: 'Rejecting…' })).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Delete the page from its deletion request', () => {
  it('S05.4 AC6 "Delete page" opens the S05.3 confirmation, deletes the page and goes to "Pages to review" without the request', async () => {
    const queueReads = { count: 0 };
    server.use(
      http.get(REVIEW_QUEUE, () => {
        queueReads.count += 1;
        return HttpResponse.json({ items: reviewQueueFixture.items });
      }),
    );
    const slugs = deleteHandler(() => HttpResponse.json(deletedInstrumentFixture));
    const { user, router } = await openRequest();

    await user.click(screen.getByRole('button', { name: 'Delete page' }));
    const confirmation = screen.getByRole('region', { name: `Delete ${NAME}?` });
    expect(
      within(confirmation).getByRole('heading', { level: 2, name: `Delete ${NAME}?` }),
    ).toHaveFocus();
    await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pages to review' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/review');
    expect(slugs).toEqual([deletionRequestReviewFixture.slug]);
    await findStatusWith(`${NAME} was deleted.`);
    const list = await screen.findByRole('list', { name: 'Pages to review' });
    expect(within(list).queryByText('Deletion request')).not.toBeInTheDocument();
    expect(queueReads.count).toBeGreaterThanOrEqual(1);
  });

  it('S05.4 AC6 "Cancel" closes the confirmation, sends nothing and keeps the request', async () => {
    const slugs = deleteHandler(() => HttpResponse.json(deletedInstrumentFixture));
    const { user, router } = await openRequest();

    await user.click(screen.getByRole('button', { name: 'Delete page' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('button', { name: 'Delete page' })).toHaveFocus();
    expect(slugs).toHaveLength(0);
    expect(router.state.location.pathname).toBe(PAGE);
  });

  it.each([
    [
      'offline',
      () => HttpResponse.error(),
      "Couldn't reach LabSafe. Check your connection and try again.",
      false,
    ],
    [
      'a 401',
      () => errorResponse(401, 'UNAUTHENTICATED', 'Not logged in.'),
      'Your session has ended. Log in again in another tab, then try again here.',
      false,
    ],
    [
      'a 403',
      () => errorResponse(403, 'FORBIDDEN', 'Only admins can delete pages here.'),
      'Only admins can delete pages here.',
      false,
    ],
    ['a 404', () => errorResponse(404, 'NOT_FOUND', 'Not found.'), PAGE_DELETED_TEXT, true],
    [
      'a 500',
      () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'),
      'Something went wrong on our side. Try again.',
      false,
    ],
  ])(
    'S05.4 AC10 a delete that fails with %s shows one alert and changes nothing else',
    async (_l, fail, text, backToQueue) => {
      const slugs = deleteHandler(() => fail());
      const { user, router } = await openRequest();

      await user.type(screen.getByRole('textbox', { name: 'Note for the contributor' }), NOTE);
      await user.click(screen.getByRole('button', { name: 'Delete page' }));
      const confirmation = screen.getByRole('region', { name: `Delete ${NAME}?` });
      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      const alert = await within(confirmation).findByRole('alert');
      expect(alert).toHaveTextContent(text);
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      if (backToQueue) {
        expect(
          within(alert).getByRole('link', { name: 'Back to pages to review' }),
        ).toHaveAttribute('href', '/admin/review');
      } else {
        expect(within(alert).queryByRole('link')).not.toBeInTheDocument();
      }
      expect(slugs).toEqual([deletionRequestReviewFixture.slug]);
      expect(router.state.location.pathname).toBe(PAGE);
      expect(within(confirmation).getByRole('button', { name: 'Delete page' })).toBeEnabled();
      expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeEnabled();
      expect(screen.getByRole('textbox', { name: 'Note for the contributor' })).toHaveValue(NOTE);
      expect(screen.getByRole('heading', { level: 2, name: NAME })).toBeInTheDocument();
    },
  );
});

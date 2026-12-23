import { DeletedInstrument } from '@labsafe/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  ADMIN_INSTRUMENT,
  deletedInstrumentFixture,
  errorResponse,
  publishedPageFixture,
  rotavapContent,
  server,
} from '../test/msw';
import { DeletePageConfirmation } from './DeletePageConfirmation';

const SLUG = publishedPageFixture.slug;
const NAME = rotavapContent.name;
const TEXT =
  "Students will no longer find this page. Its photos and any update or deletion request waiting for review are removed too. This can't be undone.";

/** Counts the `DELETE /api/admin/instruments/:slug` calls, answering each with `respond`. */
function deleteHandler(respond: () => Response | Promise<Response>) {
  const calls: string[] = [];
  server.use(
    http.delete(ADMIN_INSTRUMENT, ({ params }) => {
      calls.push(String(params.slug));
      return respond();
    }),
  );
  return calls;
}

/** The component alone, in a router (for "Back to pages to review") with a fresh QueryClient. */
function renderConfirmation() {
  const onDeleted = vi.fn<(deleted: DeletedInstrument) => void>();
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <DeletePageConfirmation slug={SLUG} name={NAME} headingLevel={2} onDeleted={onDeleted} />
        ),
      },
    ],
    { initialEntries: ['/'] },
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user, onDeleted };
}

async function openConfirmation(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Delete page' }));
  return screen.getByRole('region', { name: `Delete ${NAME}?` });
}

describe('DeletePageConfirmation', () => {
  it('S05.3 AC2 opens the confirmation in place with its heading focused, the text and both buttons', async () => {
    const calls = deleteHandler(() => HttpResponse.json(deletedInstrumentFixture));
    const { user } = renderConfirmation();

    const confirmation = await openConfirmation(user);

    const heading = within(confirmation).getByRole('heading', {
      level: 2,
      name: `Delete ${NAME}?`,
    });
    expect(heading).toHaveFocus();
    expect(within(confirmation).getByText(TEXT)).toBeInTheDocument();
    expect(within(confirmation).getByRole('button', { name: 'Delete page' })).toBeEnabled();
    expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeEnabled();
    // In place: the opening button is replaced by the confirmation.
    expect(screen.getAllByRole('button', { name: 'Delete page' })).toHaveLength(1);
    expect(calls).toEqual([]);
  });

  it('S05.3 AC2 Cancel closes the confirmation, sends nothing and returns the focus to "Delete page"', async () => {
    const calls = deleteHandler(() => HttpResponse.json(deletedInstrumentFixture));
    const { user, onDeleted } = renderConfirmation();

    const confirmation = await openConfirmation(user);
    await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('region', { name: `Delete ${NAME}?` })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete page' })).toHaveFocus();
    expect(calls).toEqual([]);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('S05.3 AC2 Escape does the same as Cancel', async () => {
    const calls = deleteHandler(() => HttpResponse.json(deletedInstrumentFixture));
    const { user } = renderConfirmation();

    await openConfirmation(user);
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('region', { name: `Delete ${NAME}?` })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete page' })).toHaveFocus();
    expect(calls).toEqual([]);
  });

  it('S06.3 AC6 Escape closes after the focus left the confirmation, sends nothing and returns the focus', async () => {
    const calls = deleteHandler(() => HttpResponse.json(deletedInstrumentFixture));
    const onDeleted = vi.fn<(deleted: DeletedInstrument) => void>();
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <>
              <a href="/elsewhere">Elsewhere</a>
              <DeletePageConfirmation
                slug={SLUG}
                name={NAME}
                headingLevel={2}
                onDeleted={onDeleted}
              />
            </>
          ),
        },
      ],
      { initialEntries: ['/'] },
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await openConfirmation(user);
    const elsewhere = screen.getByRole('link', { name: 'Elsewhere' });
    elsewhere.focus();
    expect(elsewhere).toHaveFocus();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('region', { name: `Delete ${NAME}?` })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete page' })).toHaveFocus();
    expect(calls).toEqual([]);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('S06.3 AC6 Escape while Deleting… does nothing', async () => {
    const calls = deleteHandler(async () => {
      await delay(100);
      return HttpResponse.json(deletedInstrumentFixture);
    });
    const { user, onDeleted } = renderConfirmation();

    const confirmation = await openConfirmation(user);
    await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));
    expect(within(confirmation).getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    await user.keyboard('{Escape}');

    expect(screen.getByRole('region', { name: `Delete ${NAME}?` })).toBeInTheDocument();
    expect(within(confirmation).getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledWith(deletedInstrumentFixture));
    expect(calls).toEqual([SLUG]);
  });

  it('S05.3 AC2 opens again clean after Cancel', async () => {
    deleteHandler(() => errorResponse(403, 'FORBIDDEN', 'Forbidden.'));
    const { user } = renderConfirmation();

    let confirmation = await openConfirmation(user);
    await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));
    expect(await within(confirmation).findByRole('alert')).toBeInTheDocument();
    await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }));

    confirmation = await openConfirmation(user);
    expect(within(confirmation).queryByRole('alert')).toBeNull();
  });

  it('S05.3 AC3 shows "Deleting…" with both buttons disabled while sent, then calls back with the deleted page', async () => {
    const calls = deleteHandler(async () => {
      await delay(50);
      return HttpResponse.json(deletedInstrumentFixture);
    });
    const { user, onDeleted } = renderConfirmation();

    const confirmation = await openConfirmation(user);
    await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

    expect(within(confirmation).getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledWith(deletedInstrumentFixture));
    expect(calls).toEqual([SLUG]);
  });

  describe('S05.3 AC7 a failed delete keeps the confirmation open with one alert', () => {
    const cases: [string, () => Response, string][] = [
      [
        'offline',
        () => HttpResponse.error(),
        "Couldn't reach LabSafe. Check your connection and try again.",
      ],
      [
        '401',
        () => errorResponse(401, 'UNAUTHENTICATED', 'Not logged in.'),
        'Your session has ended. Log in again in another tab, then try again here.',
      ],
      ['403', () => errorResponse(403, 'FORBIDDEN', 'Forbidden.'), 'Only admins can delete pages.'],
      [
        '500',
        () => errorResponse(500, 'INTERNAL_ERROR', 'Internal error.'),
        'Something went wrong on our side. Try again.',
      ],
      [
        'a body outside the contract',
        () => HttpResponse.json({ slug: '' }),
        'Something went wrong on our side. Try again.',
      ],
    ];

    it.each(cases)('S05.3 AC7 %s', async (_label, respond, message) => {
      deleteHandler(respond);
      const { user, onDeleted } = renderConfirmation();

      const confirmation = await openConfirmation(user);
      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      expect(await within(confirmation).findByRole('alert')).toHaveTextContent(message);
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(
        within(confirmation).queryByRole('link', { name: 'Back to pages to review' }),
      ).toBeNull();
      expect(within(confirmation).getByRole('button', { name: 'Delete page' })).toBeEnabled();
      expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeEnabled();
      expect(onDeleted).not.toHaveBeenCalled();
    });

    it('S05.3 AC7 404 "This page has already been deleted." with "Back to pages to review"', async () => {
      deleteHandler(() => errorResponse(404, 'NOT_FOUND', 'Not found.'));
      const { user, onDeleted } = renderConfirmation();

      const confirmation = await openConfirmation(user);
      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      const alert = await within(confirmation).findByRole('alert');
      expect(alert).toHaveTextContent('This page has already been deleted.');
      expect(within(alert).getByRole('link', { name: 'Back to pages to review' })).toHaveAttribute(
        'href',
        '/admin/review',
      );
      expect(onDeleted).not.toHaveBeenCalled();
    });

    it('S05.3 AC7 a second try replaces the first alert', async () => {
      let call = 0;
      deleteHandler(() => {
        call += 1;
        return call === 1 ? HttpResponse.error() : errorResponse(403, 'FORBIDDEN', 'Forbidden.');
      });
      const { user } = renderConfirmation();

      const confirmation = await openConfirmation(user);
      const confirm = within(confirmation).getByRole('button', { name: 'Delete page' });
      await user.click(confirm);
      expect(await within(confirmation).findByRole('alert')).toHaveTextContent(
        "Couldn't reach LabSafe.",
      );
      await user.click(confirm);

      expect(await within(confirmation).findByText('Only admins can delete pages.')).toBeVisible();
      expect(screen.getAllByRole('alert')).toHaveLength(1);
    });
  });

  describe('optional onNotFound (S06.3)', () => {
    function renderWithOnNotFound() {
      const onDeleted = vi.fn<(deleted: DeletedInstrument) => void>();
      const onNotFound = vi.fn<() => void>();
      const router = createMemoryRouter(
        [
          {
            path: '/',
            element: (
              <DeletePageConfirmation
                slug={SLUG}
                name={NAME}
                headingLevel={3}
                onDeleted={onDeleted}
                onNotFound={onNotFound}
              />
            ),
          },
        ],
        { initialEntries: ['/'] },
      );
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const user = userEvent.setup();
      render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      return { user, onDeleted, onNotFound };
    }

    it('S06.3 AC4 a 404 calls onNotFound instead of the in-place alert', async () => {
      deleteHandler(() => errorResponse(404, 'NOT_FOUND', 'Not found.'));
      const { user, onDeleted, onNotFound } = renderWithOnNotFound();

      const confirmation = await openConfirmation(user);
      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      await vi.waitFor(() => expect(onNotFound).toHaveBeenCalledOnce());
      expect(onDeleted).not.toHaveBeenCalled();
      expect(within(confirmation).queryByRole('alert')).toBeNull();
      expect(
        screen.queryByRole('link', { name: 'Back to pages to review' }),
      ).not.toBeInTheDocument();
    });

    it('S06.3 AC5 other failures still show the alert and do not call onNotFound', async () => {
      deleteHandler(() => errorResponse(403, 'FORBIDDEN', 'Forbidden.'));
      const { user, onDeleted, onNotFound } = renderWithOnNotFound();

      const confirmation = await openConfirmation(user);
      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      expect(await within(confirmation).findByRole('alert')).toHaveTextContent(
        'Only admins can delete pages.',
      );
      expect(onNotFound).not.toHaveBeenCalled();
      expect(onDeleted).not.toHaveBeenCalled();
    });
  });
});

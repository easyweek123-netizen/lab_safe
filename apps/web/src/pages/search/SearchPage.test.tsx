import { SEARCH_TEXT_MAX } from '@labsafe/shared';
import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ADMIN_INSTRUMENT,
  adminUser,
  approvedUser,
  deletedInstrumentFixture,
  errorResponse,
  INSTRUMENTS,
  instrumentSearchHandler,
  ME,
  meHandler,
  pendingUser,
  publishedPageFixture,
  publishedPageHandler,
  rejectedUser,
  reviewQueueFixture,
  reviewQueueHandler,
  searchResultsFixture,
  server,
} from '../../test/msw';
import { renderApp } from '../../test/render';

const BOX = 'Search by name, manufacturer or model';
const [autoclave, balance, rotavap] = searchResultsFixture.items;

/** Every request to `GET /api/instruments`, with its `q` (null: not sent), answered by `answer`. */
function recordSearches(answer: () => Response | Promise<Response> = () => okAnswer()) {
  const sent: (string | null)[] = [];
  server.use(
    http.get(INSTRUMENTS, ({ request }) => {
      sent.push(new URL(request.url).searchParams.get('q'));
      return answer();
    }),
  );
  return sent;
}

function okAnswer(items = searchResultsFixture.items) {
  return HttpResponse.json({ items });
}

function rowNames(): string[] {
  return screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent ?? '');
}

async function expectResultsShown(count: string) {
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(count));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
}

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('Search page', () => {
  it('S06.1 AC1 shows h1 "LabSafe", the labelled box, "Search", the count and every row in the order received', async () => {
    renderApp('/');

    expect(screen.getByRole('heading', { level: 1, name: 'LabSafe' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Search' })).toBeInTheDocument();
    await expectResultsShown('3 safety pages');

    expect(rowNames()).toEqual(['autoclave', 'Balance', 'Rotary evaporator']);
    const rows = within(screen.getByRole('list', { name: 'Search results' })).getAllByRole(
      'listitem',
    );
    expect(rows).toHaveLength(3);
    const first = rows[0];
    if (!first || !autoclave || !rotavap) throw new Error('fixture has three rows');
    expect(within(first).getByRole('link', { name: 'autoclave' })).toHaveAttribute(
      'href',
      '/instruments/autoclave',
    );
    const photo = within(first).getByRole('img', { name: 'Photo of autoclave' });
    expect(photo).toHaveAttribute('src', `/api/photos/${autoclave.photoId}`);
    expect(photo).toHaveAttribute('loading', 'lazy');
    expect(photo).toHaveAttribute('width');
    expect(photo).toHaveAttribute('height');
    expect(first).toHaveTextContent('Lab room: Teaching lab 2 (LAB-102)');
    expect(first).toHaveTextContent('Hazard level: High');
    expect(rows[2]).toHaveTextContent('Lab room: Teaching lab 1 (LAB-101)');
    expect(rows[2]).toHaveTextContent('Hazard level: Medium');
    expect(
      within(rows[2] as HTMLElement).getByRole('link', { name: rotavap.name }),
    ).toHaveAttribute('href', `/instruments/${rotavap.slug}`);
  });

  it('S06.5 AC3 gives every result photo the alt text "Photo of <name>" and shows hazard level as words', async () => {
    renderApp('/');
    await expectResultsShown('3 safety pages');

    const rows = within(screen.getByRole('list', { name: 'Search results' })).getAllByRole(
      'listitem',
    );
    expect(rows).toHaveLength(3);
    if (!autoclave || !balance || !rotavap) throw new Error('fixture has three rows');
    expect(
      within(rows[0] as HTMLElement).getByRole('img', { name: 'Photo of autoclave' }),
    ).toHaveAttribute('alt', 'Photo of autoclave');
    expect(
      within(rows[1] as HTMLElement).getByRole('img', { name: 'Photo of Balance' }),
    ).toHaveAttribute('alt', 'Photo of Balance');
    expect(
      within(rows[2] as HTMLElement).getByRole('img', { name: 'Photo of Rotary evaporator' }),
    ).toHaveAttribute('alt', 'Photo of Rotary evaporator');
    expect(rows[0]).toHaveTextContent('Hazard level: High');
    expect(rows[1]).toHaveTextContent('Hazard level: Low');
    expect(rows[2]).toHaveTextContent('Hazard level: Medium');
  });

  it('S06.1 AC2 sends the trimmed text on Enter, writes it to the address and lists what matched', async () => {
    const sent = recordSearches(() =>
      sent.at(-1) === 'rotary' ? okAnswer(rotavap ? [rotavap] : []) : okAnswer(),
    );
    const { user, router } = renderApp('/');
    await expectResultsShown('3 safety pages');

    await user.type(screen.getByRole('searchbox', { name: BOX }), '  rotary  {Enter}');

    await expectResultsShown('1 safety page');
    expect(rowNames()).toEqual(['Rotary evaporator']);
    expect(sent).toEqual([null, 'rotary']);
    expect(router.state.location.search).toBe('?q=rotary');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('rotary');
  });

  it('S06.1 AC2 sends the text with the "Search" button, URL-encoded', async () => {
    const sent = recordSearches();
    const { user, router } = renderApp('/');
    await expectResultsShown('3 safety pages');

    await user.type(screen.getByRole('searchbox', { name: BOX }), 'büchi r-300 & co');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => expect(sent).toEqual([null, 'büchi r-300 & co']));
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe('büchi r-300 & co');
  });

  it('S06.1 AC2 typing alone sends nothing', async () => {
    const sent = recordSearches();
    const { user, router } = renderApp('/');
    await expectResultsShown('3 safety pages');

    await user.type(screen.getByRole('searchbox', { name: BOX }), 'rotary');

    expect(sent).toEqual([null]);
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('status')).toHaveTextContent('3 safety pages');
  });

  it('S06.1 AC2 a search of only spaces removes q and lists every page', async () => {
    const sent = recordSearches();
    const { user, router } = renderApp('/?q=rotary');
    await expectResultsShown('3 safety pages');
    const box = screen.getByRole('searchbox', { name: BOX });
    expect(box).toHaveValue('rotary');

    await user.clear(box);
    await user.type(box, '   {Enter}');

    await waitFor(() => expect(sent).toEqual(['rotary', null]));
    expect(router.state.location.search).toBe('');
    expect(box).toHaveValue('');
    await expectResultsShown('3 safety pages');
  });

  it('S06.1 AC4 shows "No safety pages match your search." when nothing matches', async () => {
    server.use(instrumentSearchHandler({ items: [] }));
    renderApp('/?q=zzz');

    await expectResultsShown('No safety pages match your search.');
    expect(screen.queryByRole('list', { name: 'Search results' })).not.toBeInTheDocument();
  });

  it('S06.1 AC4 shows "No safety pages yet." when nothing is published and nothing is typed', async () => {
    server.use(instrumentSearchHandler({ items: [] }));
    renderApp('/');

    await expectResultsShown('No safety pages yet.');
  });

  it('S06.1 AC4 shows "1 safety page" when one page matches', async () => {
    server.use(instrumentSearchHandler({ items: balance ? [balance] : [] }));
    renderApp('/?q=balance');

    await expectResultsShown('1 safety page');
    expect(rowNames()).toEqual(['Balance']);
  });

  it('S06.1 AC5 shows "Searching…" in the status while the search loads', async () => {
    server.use(
      http.get(INSTRUMENTS, async () => {
        await delay('infinite');
        return okAnswer();
      }),
    );
    renderApp('/?q=rotary');

    expect(await screen.findByRole('status')).toHaveTextContent('Searching…');
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });

  it.each([
    ['a 500', () => errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')],
    ['a network error', () => HttpResponse.error()],
    ['an answer outside the contract', () => HttpResponse.json({ items: 'oops' })],
  ])(
    'S06.1 AC5 shows the alert and "Retry" instead of the results on %s, keeping the text',
    async (_label, failure) => {
      server.use(http.get(INSTRUMENTS, failure));
      renderApp('/?q=rotary');

      expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load, try again.");
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
      expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('rotary');
    },
  );

  it('S06.1 AC5 fails at once offline, without a retry, then "Retry" back online shows the results', async () => {
    onlineManager.setOnline(false);
    let online = false;
    const sent = recordSearches(() => (online ? okAnswer() : HttpResponse.error()));
    const { user } = renderApp('/?q=rotary');

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load, try again.");
    expect(sent).toEqual(['rotary']);

    online = true;
    act(() => onlineManager.setOnline(true));
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    await expectResultsShown('3 safety pages');
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(sent).toEqual(['rotary', 'rotary']);
    expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('rotary');
  });

  it('S06.1 AC5 shows "Searching…" while "Retry" runs', async () => {
    let calls = 0;
    server.use(
      http.get(INSTRUMENTS, async () => {
        calls += 1;
        if (calls === 1) return HttpResponse.error();
        await delay('infinite');
        return okAnswer();
      }),
    );
    const { user } = renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Searching…');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('S06.1 AC5 keeps the results when a background refresh fails', async () => {
    const { queryClient } = renderApp('/');
    await expectResultsShown('3 safety pages');

    server.use(http.get(INSTRUMENTS, () => HttpResponse.error()));
    await act(() => queryClient.refetchQueries({ queryKey: ['instrument-search'] }));

    expect(screen.getByRole('status')).toHaveTextContent('3 safety pages');
    expect(rowNames()).toEqual(['autoclave', 'Balance', 'Rotary evaporator']);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('S06.1 AC6 Back from a result restores the text and the cached results without "Searching…"', async () => {
    server.use(publishedPageHandler(publishedPageFixture));
    const sent = recordSearches(() =>
      sent.at(-1) === 'evaporator' ? okAnswer(rotavap ? [rotavap] : []) : okAnswer(),
    );
    const { user, router } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await user.type(screen.getByRole('searchbox', { name: BOX }), 'evaporator{Enter}');
    await expectResultsShown('1 safety page');

    await user.click(screen.getByRole('link', { name: 'Rotary evaporator' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Rotary evaporator' }),
    ).toBeInTheDocument();

    await act(() => router.navigate(-1));

    expect(router.state.location.search).toBe('?q=evaporator');
    expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('evaporator');
    expect(screen.getByRole('status')).toHaveTextContent('1 safety page');
    expect(rowNames()).toEqual(['Rotary evaporator']);
  });

  it('S06.1 AC6 the header link "LabSafe" leads to / with an empty box and every page', async () => {
    const sent = recordSearches(() =>
      sent.at(-1) === 'evaporator' ? okAnswer(rotavap ? [rotavap] : []) : okAnswer(),
    );
    const { user, router } = renderApp('/?q=evaporator');
    await expectResultsShown('1 safety page');

    await user.click(within(screen.getByRole('banner')).getByRole('link', { name: 'LabSafe' }));

    await expectResultsShown('3 safety pages');
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('');
  });

  it('S06.1 AC6 the not-found page leads home to the search page', async () => {
    const { user } = renderApp('/does-not-exist');

    await user.click(await screen.findByRole('link', { name: 'Go to the home page' }));

    expect(await screen.findByRole('searchbox', { name: BOX })).toBeInTheDocument();
    await expectResultsShown('3 safety pages');
  });

  it('S06.1 AC11 the search box is a search input that accepts at most 200 characters', () => {
    renderApp('/');

    const box = screen.getByRole('searchbox', { name: BOX });
    expect(box).toHaveAttribute('type', 'search');
    expect(box).toHaveAttribute('maxLength', String(SEARCH_TEXT_MAX));
  });

  it('S06.1 AC12 announces the count in the one status region and keeps the focus on the box after Enter', async () => {
    const sent = recordSearches(() => (sent.at(-1) === 'zzz' ? okAnswer([]) : okAnswer()));
    const { user } = renderApp('/');
    await expectResultsShown('3 safety pages');
    const status = screen.getByRole('status');
    const box = screen.getByRole('searchbox', { name: BOX });

    await user.type(box, 'zzz{Enter}');

    await expectResultsShown('No safety pages match your search.');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toBe(status);
    expect(box).toHaveFocus();
  });

  it('S06.1 AC12 keeps the focus on "Search" after a search with the button', async () => {
    const sent = recordSearches();
    const { user } = renderApp('/');
    await expectResultsShown('3 safety pages');

    await user.type(screen.getByRole('searchbox', { name: BOX }), 'balance');
    const button = screen.getByRole('button', { name: 'Search' });
    await user.click(button);

    await waitFor(() => expect(sent).toEqual([null, 'balance']));
    await expectResultsShown('3 safety pages');
    expect(button).toHaveFocus();
  });

  describe('S06.3 delete from a result row', () => {
    const rotavapName = rotavap?.name ?? 'Rotary evaporator';
    const rotavapSlug = rotavap?.slug ?? publishedPageFixture.slug;

    /** Opens the delete confirmation in the Rotary evaporator row. */
    async function openRotavapDelete(user: { click: (el: Element) => Promise<void> }) {
      await expectResultsShown('3 safety pages');
      const rows = within(screen.getByRole('list', { name: 'Search results' })).getAllByRole(
        'listitem',
      );
      const row = rows.find((item) => within(item).queryByRole('link', { name: rotavapName }));
      if (!row) throw new Error('expected a Rotary evaporator row');
      await user.click(within(row).getByRole('button', { name: 'Delete page' }));
      return screen.getByRole('region', { name: `Delete ${rotavapName}?` });
    }

    it('S06.3 AC1 shows an approved admin "Delete page" in each result row', async () => {
      server.use(meHandler(adminUser));
      const { queryClient } = renderApp('/');
      await expectResultsShown('3 safety pages');
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));

      const rows = within(screen.getByRole('list', { name: 'Search results' })).getAllByRole(
        'listitem',
      );
      expect(rows).toHaveLength(3);
      for (const row of rows) {
        expect(within(row).getByRole('button', { name: 'Delete page' })).toBeInTheDocument();
      }
    });

    it.each([
      ['an anonymous visitor', null],
      ['an approved contributor (also the author)', approvedUser],
      ['a pending account', pendingUser],
      ['a rejected account', rejectedUser],
    ])('S06.3 AC1 shows %s no "Delete page"', async (_label, user) => {
      server.use(meHandler(user));
      const { queryClient } = renderApp('/');
      await expectResultsShown('3 safety pages');
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));

      expect(screen.queryByRole('button', { name: 'Delete page' })).toBeNull();
      expect(rowNames()).toEqual(['autoclave', 'Balance', 'Rotary evaporator']);
    });

    it('S06.3 AC1 shows no "Delete page" while "me" loads, and the rows are unchanged', async () => {
      server.use(
        http.get(ME, async () => {
          await delay('infinite');
          return HttpResponse.json({ user: adminUser });
        }),
      );
      renderApp('/');
      await expectResultsShown('3 safety pages');

      expect(screen.queryByRole('button', { name: 'Delete page' })).toBeNull();
      expect(rowNames()).toEqual(['autoclave', 'Balance', 'Rotary evaporator']);
    });

    it('S06.3 AC1 shows no "Delete page" when "me" fails, and the rows are unchanged', async () => {
      server.use(http.get(ME, () => errorResponse(500, 'INTERNAL_ERROR', 'Internal error.')));
      const { queryClient } = renderApp('/');
      await expectResultsShown('3 safety pages');
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));

      expect(screen.queryByRole('button', { name: 'Delete page' })).toBeNull();
      expect(rowNames()).toEqual(['autoclave', 'Balance', 'Rotary evaporator']);
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('S06.3 AC2 opens the confirmation in the row with an h3 focused', async () => {
      server.use(meHandler(adminUser));
      const { user } = renderApp('/');
      const confirmation = await openRotavapDelete(user);

      const heading = within(confirmation).getByRole('heading', {
        level: 3,
        name: `Delete ${rotavapName}?`,
      });
      expect(heading).toHaveFocus();
      expect(within(confirmation).getByRole('button', { name: 'Delete page' })).toBeEnabled();
      expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeEnabled();
    });

    it('S06.3 AC2 Cancel closes the confirmation, sends nothing and returns the focus to "Delete page"', async () => {
      const deleted: string[] = [];
      server.use(
        meHandler(adminUser),
        http.delete(ADMIN_INSTRUMENT, ({ params }) => {
          deleted.push(String(params.slug));
          return HttpResponse.json(deletedInstrumentFixture);
        }),
      );
      const { user } = renderApp('/');
      const confirmation = await openRotavapDelete(user);

      await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('region', { name: `Delete ${rotavapName}?` })).toBeNull();
      expect(screen.getAllByRole('button', { name: 'Delete page' })).toHaveLength(3);
      const rows = within(screen.getByRole('list', { name: 'Search results' })).getAllByRole(
        'listitem',
      );
      const row = rows.find((item) => within(item).queryByRole('link', { name: rotavapName }));
      if (!row) throw new Error('expected a Rotary evaporator row');
      expect(within(row).getByRole('button', { name: 'Delete page' })).toHaveFocus();
      expect(deleted).toEqual([]);
    });

    it('S06.3 AC2 Escape closes the confirmation, sends nothing and returns the focus to "Delete page"', async () => {
      const deleted: string[] = [];
      server.use(
        meHandler(adminUser),
        http.delete(ADMIN_INSTRUMENT, ({ params }) => {
          deleted.push(String(params.slug));
          return HttpResponse.json(deletedInstrumentFixture);
        }),
      );
      const { user } = renderApp('/');
      await openRotavapDelete(user);

      await user.keyboard('{Escape}');

      expect(screen.queryByRole('region', { name: `Delete ${rotavapName}?` })).toBeNull();
      const rows = within(screen.getByRole('list', { name: 'Search results' })).getAllByRole(
        'listitem',
      );
      const row = rows.find((item) => within(item).queryByRole('link', { name: rotavapName }));
      if (!row) throw new Error('expected a Rotary evaporator row');
      expect(within(row).getByRole('button', { name: 'Delete page' })).toHaveFocus();
      expect(deleted).toEqual([]);
    });

    it('S06.3 AC3 confirms a delete: "Deleting…", then the focused status, the row gone and the count down', async () => {
      const deleted: string[] = [];
      server.use(
        meHandler(adminUser),
        reviewQueueHandler(reviewQueueFixture),
        http.get(INSTRUMENTS, () =>
          HttpResponse.json({
            items:
              deleted.length === 0
                ? searchResultsFixture.items
                : searchResultsFixture.items.filter((item) => item.slug !== rotavapSlug),
          }),
        ),
        http.delete(ADMIN_INSTRUMENT, async ({ params }) => {
          await delay(50);
          deleted.push(String(params.slug));
          return HttpResponse.json(deletedInstrumentFixture);
        }),
      );
      const { user, router } = renderApp('/?q=rotary');
      const confirmation = await openRotavapDelete(user);

      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      expect(within(confirmation).getByRole('button', { name: 'Deleting…' })).toBeDisabled();
      expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeDisabled();

      const outcome = await screen.findByText(`${rotavapName} was deleted.`);
      expect(outcome).toHaveAttribute('role', 'status');
      expect(outcome).toHaveAttribute('tabIndex', '-1');
      expect(outcome).toHaveFocus();
      await waitFor(() => expect(screen.getByText('2 safety pages')).toBeInTheDocument());
      expect(rowNames()).toEqual(['autoclave', 'Balance']);
      expect(screen.queryByRole('link', { name: rotavapName })).toBeNull();
      expect(deleted).toEqual([rotavapSlug]);
      expect(router.state.location.search).toBe('?q=rotary');
      expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('rotary');
    });

    it('S06.3 AC3 clears the delete status on the next search', async () => {
      const deleted: string[] = [];
      server.use(
        meHandler(adminUser),
        reviewQueueHandler(reviewQueueFixture),
        http.get(INSTRUMENTS, ({ request }) => {
          const q = new URL(request.url).searchParams.get('q');
          const items =
            deleted.length === 0
              ? searchResultsFixture.items
              : searchResultsFixture.items.filter((item) => item.slug !== rotavapSlug);
          if (q === 'balance') {
            return HttpResponse.json({ items: items.filter((item) => item.slug === 'balance') });
          }
          return HttpResponse.json({ items });
        }),
        http.delete(ADMIN_INSTRUMENT, ({ params }) => {
          deleted.push(String(params.slug));
          return HttpResponse.json(deletedInstrumentFixture);
        }),
      );
      const { user } = renderApp('/');
      const confirmation = await openRotavapDelete(user);
      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));
      expect(await screen.findByText(`${rotavapName} was deleted.`)).toHaveAttribute(
        'role',
        'status',
      );

      await user.type(screen.getByRole('searchbox', { name: BOX }), 'balance{Enter}');

      await expectResultsShown('1 safety page');
      expect(screen.queryByText(`${rotavapName} was deleted.`)).not.toBeInTheDocument();
    });

    it('S06.3 AC4 a 404 shows the focused not-found status and the row leaves', async () => {
      let gone = false;
      server.use(
        meHandler(adminUser),
        reviewQueueHandler(reviewQueueFixture),
        http.get(INSTRUMENTS, () =>
          HttpResponse.json({
            items: gone
              ? searchResultsFixture.items.filter((item) => item.slug !== rotavapSlug)
              : searchResultsFixture.items,
          }),
        ),
        http.delete(ADMIN_INSTRUMENT, () => {
          gone = true;
          return errorResponse(404, 'NOT_FOUND', 'Not found.');
        }),
      );
      const { user, router } = renderApp('/?q=rotary&hazardLevel=MEDIUM');
      const confirmation = await openRotavapDelete(user);

      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      const outcome = await screen.findByText(
        `${rotavapName} was not found. It may have been deleted already.`,
      );
      expect(outcome).toHaveAttribute('role', 'status');
      expect(outcome).toHaveFocus();
      expect(within(confirmation).queryByRole('alert')).toBeNull();
      await waitFor(() => expect(screen.queryByRole('link', { name: rotavapName })).toBeNull());
      expect(router.state.location.search).toBe('?q=rotary&hazardLevel=MEDIUM');
    });

    describe('S06.3 AC5 a failed delete keeps the confirmation open with one alert', () => {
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
        [
          '403',
          () => errorResponse(403, 'FORBIDDEN', 'Forbidden.'),
          'Only admins can delete pages.',
        ],
        [
          'anything else',
          () => errorResponse(500, 'INTERNAL_ERROR', 'Internal error.'),
          'Something went wrong on our side. Try again.',
        ],
      ];

      it.each(cases)('S06.3 AC5 %s', async (_label, respond, message) => {
        server.use(meHandler(adminUser), http.delete(ADMIN_INSTRUMENT, respond));
        const { user } = renderApp('/');
        const confirmation = await openRotavapDelete(user);

        await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

        expect(await within(confirmation).findByRole('alert')).toHaveTextContent(message);
        expect(screen.getAllByRole('alert')).toHaveLength(1);
        expect(screen.getByRole('link', { name: rotavapName })).toBeInTheDocument();
        expect(within(confirmation).getByRole('button', { name: 'Delete page' })).toBeEnabled();
        expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeEnabled();
        expect(screen.queryByText(`${rotavapName} was deleted.`)).not.toBeInTheDocument();
      });
    });
  });
});

import { MySubmissions } from '@labsafe/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  ADMIN_INSTRUMENT,
  adminUser,
  approvedUser,
  deletedInstrumentFixture,
  deletionRequestFixture,
  errorResponse,
  INSTRUMENT_DELETION_REQUEST,
  liveSubmissionsFixture,
  meHandler,
  MY_SUBMISSIONS,
  reviewQueueFixture,
  reviewQueueHandler,
  mySubmissionsFixture,
  mySubmissionsHandler,
  server,
} from '../../test/msw';
import { renderApp } from '../../test/render';

const PAGE = '/contribute';

/** Two submissions, newest first, as `GET /api/submissions/mine` answers. */
const twoSubmissions = MySubmissions.parse({
  submissions: [
    {
      id: '3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e02',
      kind: 'NEW',
      name: 'Fume hood',
      status: 'PENDING',
      submittedAt: '2026-11-24T15:30:00.000Z',
      slug: null,
      reviewNote: null,
      livePage: null,
    },
    ...mySubmissionsFixture.submissions,
    {
      id: '3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e03',
      kind: 'NEW',
      name: 'Centrifuge',
      status: 'PENDING',
      submittedAt: '2026-11-02T09:00:00.000Z',
      slug: null,
      reviewNote: null,
      livePage: null,
    },
  ],
});

async function findList() {
  return screen.findByRole('list', { name: 'My submissions' });
}

describe('My submissions on /contribute', () => {
  it('S03.1 AC16 lists the own submissions newest first with name, date and "Status: Pending"', async () => {
    server.use(meHandler(approvedUser), mySubmissionsHandler(twoSubmissions));
    renderApp(PAGE);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contributor area' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Here you will write and update safety pages.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New safety page' })).toHaveAttribute(
      'href',
      '/contribute/new',
    );
    expect(screen.getByRole('heading', { level: 2, name: 'My submissions' })).toBeInTheDocument();

    const rows = within(await findList()).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    const [first, second, third] = rows as [HTMLElement, HTMLElement, HTMLElement];
    expect(first).toHaveTextContent('Fume hood');
    expect(second).toHaveTextContent('Rotary evaporator');
    expect(third).toHaveTextContent('Centrifuge');

    expect(within(second).getByText('Rotary evaporator')).toBeInTheDocument();
    expect(within(second).getByText(/^Submitted/)).toHaveTextContent('Submitted 24 Nov 2026');
    expect(within(second).getByText('Status: Pending')).toBeInTheDocument();
    expect(within(third).getByText(/^Submitted/)).toHaveTextContent('Submitted 2 Nov 2026');
  });

  it('S03.1 AC16 shows "You haven\'t submitted any pages yet." when the list is empty', async () => {
    server.use(meHandler(approvedUser), mySubmissionsHandler({ submissions: [] }));
    renderApp(PAGE);

    expect(await screen.findByText("You haven't submitted any pages yet.")).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'My submissions' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('S03.1 AC16 shows status "Loading your submissions…" while the list loads', async () => {
    server.use(
      meHandler(approvedUser),
      http.get(MY_SUBMISSIONS, async () => {
        await delay('infinite');
        return HttpResponse.json(mySubmissionsFixture);
      }),
    );
    renderApp(PAGE);

    expect(await screen.findByText('Loading your submissions…')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('heading', { level: 1, name: 'Contributor area' })).toBeInTheDocument();
  });

  it('S03.1 AC16 shows alert "Couldn\'t load your submissions, try again." and Retry loads the list again', async () => {
    let calls = 0;
    server.use(
      meHandler(approvedUser),
      http.get(MY_SUBMISSIONS, () => {
        calls += 1;
        return calls === 1
          ? errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong')
          : HttpResponse.json(mySubmissionsFixture);
      }),
    );
    const { user } = renderApp(PAGE);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't load your submissions, try again.",
    );
    // The rest of the contributor area stays.
    expect(screen.getByRole('link', { name: 'New safety page' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    const list = await findList();
    expect(within(list).getByText('Rotary evaporator')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('S03.1 AC8 shows the confirmation from the router state above My submissions', async () => {
    server.use(meHandler(approvedUser), mySubmissionsHandler(mySubmissionsFixture));
    const { router } = renderApp('/');

    await router.navigate(PAGE, {
      state: { confirmation: 'Rotary evaporator was submitted and is waiting for review.' },
    });

    expect(
      await screen.findByText('Rotary evaporator was submitted and is waiting for review.'),
    ).toHaveAttribute('role', 'status');
    const row = within(await findList()).getByRole('listitem');
    expect(row).toHaveTextContent('Rotary evaporator');
    expect(row).toHaveTextContent('Submitted 24 Nov 2026');
    expect(row).toHaveTextContent('Status: Pending');
  });

  it('S03.1 AC8 shows no confirmation without router state, and ignores state that is not a text', async () => {
    server.use(meHandler(approvedUser), mySubmissionsHandler(mySubmissionsFixture));
    const { router } = renderApp(PAGE);

    await findList();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await router.navigate(PAGE, { state: { confirmation: 42 } });
    await findList();
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('S03.2 AC1 makes each name a link to its edit page', async () => {
    server.use(meHandler(approvedUser), mySubmissionsHandler(twoSubmissions));
    renderApp(PAGE);

    const list = await findList();
    expect(within(list).getByRole('link', { name: 'Rotary evaporator' })).toHaveAttribute(
      'href',
      `/contribute/submissions/${mySubmissionsFixture.submissions[0]?.id ?? ''}`,
    );
    expect(within(list).getByRole('link', { name: 'Fume hood' })).toHaveAttribute(
      'href',
      '/contribute/submissions/3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e02',
    );
  });

  it('S04.2 AC10 shows an approved row as "Status: Approved" with its name linking to the public page', async () => {
    const approvedList = MySubmissions.parse({
      submissions: [
        twoSubmissions.submissions[0],
        {
          ...mySubmissionsFixture.submissions[0],
          status: 'APPROVED',
          slug: 'rotary-evaporator',
        },
      ],
    });
    server.use(meHandler(approvedUser), mySubmissionsHandler(approvedList));
    renderApp(PAGE);

    const rows = within(await findList()).getAllByRole('listitem');
    const [pending, approved] = rows as [HTMLElement, HTMLElement];
    expect(within(approved).getByText('Status: Approved')).toBeInTheDocument();
    expect(within(approved).getByRole('link', { name: 'Rotary evaporator' })).toHaveAttribute(
      'href',
      '/instruments/rotary-evaporator',
    );
    // Nothing offers to edit the approved page.
    expect(within(approved).getAllByRole('link')).toHaveLength(1);
    expect(
      screen
        .getAllByRole('link')
        .some((link) =>
          link.getAttribute('href')?.endsWith(mySubmissionsFixture.submissions[0]?.id ?? '-'),
        ),
    ).toBe(false);
    // A pending row keeps its edit link.
    expect(within(pending).getByText('Status: Pending')).toBeInTheDocument();
    expect(within(pending).getByRole('link', { name: 'Fume hood' })).toHaveAttribute(
      'href',
      '/contribute/submissions/3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e02',
    );
  });

  it('S04.3 AC4 shows a rejected row as "Status: Rejected" with the admin\'s note word for word and the link to the fix form', async () => {
    const note = 'The photo is blurry; add the waste step to Safe operation.\nThanks!';
    const rejectedList = MySubmissions.parse({
      submissions: [
        twoSubmissions.submissions[0],
        { ...mySubmissionsFixture.submissions[0], status: 'REJECTED', reviewNote: note },
      ],
    });
    server.use(meHandler(approvedUser), mySubmissionsHandler(rejectedList));
    renderApp(PAGE);

    const rows = within(await findList()).getAllByRole('listitem');
    const [pending, rejected] = rows as [HTMLElement, HTMLElement];
    expect(within(rejected).getByText('Status: Rejected')).toBeInTheDocument();
    const shownNote = within(rejected).getByText(/^Admin's note:/);
    // Word for word, the line break kept (not collapsed into a space).
    expect(shownNote.textContent).toBe(`Admin's note: ${note}`);
    expect(shownNote).toHaveClass('whitespace-pre-wrap');
    expect(within(rejected).getByRole('link', { name: 'Rotary evaporator' })).toHaveAttribute(
      'href',
      `/contribute/submissions/${mySubmissionsFixture.submissions[0]?.id ?? ''}`,
    );
    // A pending row has no note.
    expect(within(pending).getByText('Status: Pending')).toBeInTheDocument();
    expect(within(pending).queryByText(/Admin's note/)).not.toBeInTheDocument();
  });

  it('S04.3 AC6 shows a resubmitted row as "Status: Pending" with no note', async () => {
    server.use(meHandler(approvedUser), mySubmissionsHandler(mySubmissionsFixture));
    renderApp(PAGE);

    const row = within(await findList()).getByRole('listitem');
    expect(within(row).getByText('Status: Pending')).toBeInTheDocument();
    expect(within(row).queryByText(/Admin's note/)).not.toBeInTheDocument();
  });

  describe('S05.1 updates and the live row', () => {
    const liveId = '3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e10';
    const olderId = '3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e11';
    const updateId = '3f2e1d0c-9b8a-4c7d-8e6f-5a4b3c2d1e12';

    /** A pending update, the live approved revision it updates, and an older approved revision. */
    function liveList(openUpdate: { id: string; status: 'PENDING' | 'REJECTED' } | null) {
      const update = {
        id: updateId,
        kind: 'UPDATE',
        name: 'Rotary evaporator',
        status: openUpdate?.status ?? 'PENDING',
        submittedAt: '2026-11-26T10:00:00.000Z',
        slug: null,
        reviewNote: openUpdate?.status === 'REJECTED' ? 'Add the waste step.' : null,
        livePage: null,
      };
      return MySubmissions.parse({
        submissions: [
          ...(openUpdate === null ? [] : [update]),
          {
            id: liveId,
            kind: 'UPDATE',
            name: 'Rotary evaporator',
            status: 'APPROVED',
            submittedAt: '2026-11-25T10:00:00.000Z',
            slug: 'rotary-evaporator',
            reviewNote: null,
            livePage: { openUpdate, deletionRequest: null },
          },
          {
            id: olderId,
            kind: 'NEW',
            name: 'Rotary evaporator',
            status: 'APPROVED',
            submittedAt: '2026-11-20T10:00:00.000Z',
            slug: 'rotary-evaporator',
            reviewNote: null,
            livePage: null,
          },
        ],
      });
    }

    it('S05.1 AC1 gives the live row "Suggest an update" to the suggest page and marks every update row "Update"', async () => {
      server.use(meHandler(approvedUser), mySubmissionsHandler(liveList(null)));
      renderApp(PAGE);

      const rows = within(await findList()).getAllByRole('listitem');
      expect(rows).toHaveLength(2);
      const [live, older] = rows as [HTMLElement, HTMLElement];
      expect(within(live).getByRole('link', { name: 'Suggest an update' })).toHaveAttribute(
        'href',
        '/contribute/suggest-update/rotary-evaporator',
      );
      expect(within(live).getByText('Update', { exact: true })).toBeInTheDocument();
      // An older approved revision has no action, and a new page is not marked.
      expect(within(older).queryByRole('link', { name: 'Suggest an update' })).toBeNull();
      expect(within(older).queryByText('Update', { exact: true })).toBeNull();
      expect(within(older).queryByText('New', { exact: true })).toBeNull();
      expect(screen.getAllByRole('link', { name: 'Suggest an update' })).toHaveLength(1);
    });

    it('S05.1 AC1 gives an admin who posted the page the same action', async () => {
      server.use(meHandler(adminUser), mySubmissionsHandler(liveList(null)));
      renderApp(PAGE);

      const [live] = within(await findList()).getAllByRole('listitem') as [HTMLElement];
      expect(within(live).getByRole('link', { name: 'Suggest an update' })).toHaveAttribute(
        'href',
        '/contribute/suggest-update/rotary-evaporator',
      );
    });

    it('S05.1 AC1 shows no "Suggest an update" on rows without livePage', async () => {
      server.use(meHandler(approvedUser), mySubmissionsHandler(twoSubmissions));
      renderApp(PAGE);

      await findList();
      expect(screen.queryByRole('link', { name: 'Suggest an update' })).not.toBeInTheDocument();
      expect(screen.queryByText('Update', { exact: true })).not.toBeInTheDocument();
    });

    it('S05.1 AC5 sends "Suggest an update" to the pending update and marks it "Update", "Status: Pending"', async () => {
      server.use(
        meHandler(approvedUser),
        mySubmissionsHandler(liveList({ id: updateId, status: 'PENDING' })),
      );
      renderApp(PAGE);

      const rows = within(await findList()).getAllByRole('listitem');
      expect(rows).toHaveLength(3);
      const [update, live, older] = rows as [HTMLElement, HTMLElement, HTMLElement];
      expect(within(update).getByText('Update', { exact: true })).toBeInTheDocument();
      expect(within(update).getByText('Status: Pending')).toBeInTheDocument();
      expect(within(update).getByRole('link', { name: 'Rotary evaporator' })).toHaveAttribute(
        'href',
        `/contribute/submissions/${updateId}`,
      );
      expect(within(update).queryByRole('link', { name: 'Suggest an update' })).toBeNull();
      expect(within(live).getByRole('link', { name: 'Suggest an update' })).toHaveAttribute(
        'href',
        `/contribute/submissions/${updateId}`,
      );
      expect(within(older).queryByRole('link', { name: 'Suggest an update' })).toBeNull();
    });

    it('S05.3 AC1 gives an admin\'s own live row "Delete page", and no other row', async () => {
      server.use(
        meHandler(adminUser),
        mySubmissionsHandler(liveList({ id: updateId, status: 'PENDING' })),
      );
      renderApp(PAGE);

      const [update, live, older] = within(await findList()).getAllByRole('listitem') as [
        HTMLElement,
        HTMLElement,
        HTMLElement,
      ];
      expect(within(live).getByRole('button', { name: 'Delete page' })).toBeInTheDocument();
      expect(within(update).queryByRole('button', { name: 'Delete page' })).toBeNull();
      expect(within(older).queryByRole('button', { name: 'Delete page' })).toBeNull();
      expect(screen.getAllByRole('button', { name: 'Delete page' })).toHaveLength(1);
    });

    it('S05.3 AC1 never gives a contributor\'s live row "Delete page"', async () => {
      server.use(meHandler(approvedUser), mySubmissionsHandler(liveList(null)));
      renderApp(PAGE);

      const [live] = within(await findList()).getAllByRole('listitem') as [HTMLElement];
      expect(within(live).getByRole('link', { name: 'Suggest an update' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Delete page' })).toBeNull();
    });

    it('S05.3 AC2 opens the confirmation in the row with an h3 under "My submissions"', async () => {
      server.use(meHandler(adminUser), mySubmissionsHandler(liveList(null)));
      const { user } = renderApp(PAGE);

      const [live] = within(await findList()).getAllByRole('listitem') as [HTMLElement];
      await user.click(within(live).getByRole('button', { name: 'Delete page' }));

      const confirmation = within(live).getByRole('region', { name: 'Delete Rotary evaporator?' });
      expect(
        within(confirmation).getByRole('heading', { level: 3, name: 'Delete Rotary evaporator?' }),
      ).toHaveFocus();
    });

    it('S05.3 AC3 deletes from the live row and lands on "Pages to review" with "Rotary evaporator was deleted."', async () => {
      const deleted: string[] = [];
      server.use(
        meHandler(adminUser),
        mySubmissionsHandler(liveList(null)),
        http.delete(ADMIN_INSTRUMENT, ({ params }) => {
          deleted.push(String(params.slug));
          return HttpResponse.json(deletedInstrumentFixture);
        }),
        reviewQueueHandler(reviewQueueFixture),
      );
      const { user, router } = renderApp(PAGE);

      const [live] = within(await findList()).getAllByRole('listitem') as [HTMLElement];
      await user.click(within(live).getByRole('button', { name: 'Delete page' }));
      const confirmation = within(live).getByRole('region', { name: 'Delete Rotary evaporator?' });
      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Pages to review' }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/admin/review');
      expect(screen.getByText('Rotary evaporator was deleted.')).toHaveAttribute('role', 'status');
      expect(deleted).toEqual(['rotary-evaporator']);
    });

    it("S05.3 AC7 keeps the row's confirmation open with the alert when deleting fails", async () => {
      server.use(
        meHandler(adminUser),
        mySubmissionsHandler(liveList(null)),
        http.delete(ADMIN_INSTRUMENT, () => errorResponse(403, 'FORBIDDEN', 'Forbidden.')),
      );
      const { user, router } = renderApp(PAGE);

      const [live] = within(await findList()).getAllByRole('listitem') as [HTMLElement];
      await user.click(within(live).getByRole('button', { name: 'Delete page' }));
      const confirmation = within(live).getByRole('region', { name: 'Delete Rotary evaporator?' });
      await user.click(within(confirmation).getByRole('button', { name: 'Delete page' }));

      expect(await within(confirmation).findByRole('alert')).toHaveTextContent(
        'Only admins can delete pages.',
      );
      expect(router.state.location.pathname).toBe(PAGE);
      expect(within(live).getByRole('link', { name: 'Rotary evaporator' })).toBeInTheDocument();
    });

    it('S05.1 AC5 sends "Suggest an update" to a rejected open update', async () => {
      server.use(
        meHandler(approvedUser),
        mySubmissionsHandler(liveList({ id: updateId, status: 'REJECTED' })),
      );
      renderApp(PAGE);

      const [, live] = within(await findList()).getAllByRole('listitem') as [
        HTMLElement,
        HTMLElement,
      ];
      expect(within(live).getByRole('link', { name: 'Suggest an update' })).toHaveAttribute(
        'href',
        `/contribute/submissions/${updateId}`,
      );
    });
  });

  describe('S05.4 request deletion in the live row', () => {
    const NAME = 'Rotary evaporator';
    const HEADING = `Request deletion of ${NAME}?`;
    const TEXT =
      'An admin will review your request. The page stays public until an admin deletes it.';

    /**
     * My submissions with the live row in `state` until a request was sent, then with the
     * request pending (as the server answers after a 201), and the `POST` calls.
     */
    function requestHandlers(
      respond: () => Response | Promise<Response>,
      state: Parameters<typeof liveSubmissionsFixture>[1] = null,
    ) {
      const calls: { slug: string; contentType: string | null }[] = [];
      let requested = false;
      server.use(
        meHandler(approvedUser),
        http.get(MY_SUBMISSIONS, () =>
          HttpResponse.json(
            liveSubmissionsFixture(
              null,
              requested ? { status: 'PENDING', reviewNote: null } : state,
            ),
          ),
        ),
        http.post(INSTRUMENT_DELETION_REQUEST, async ({ params, request }) => {
          calls.push({
            slug: String(params.slug),
            contentType: request.headers.get('Content-Type'),
          });
          const response = await respond();
          requested = response.status === 201;
          return response;
        }),
      );
      return calls;
    }

    const created = () => HttpResponse.json(deletionRequestFixture, { status: 201 });

    async function findLiveRow() {
      const [live] = within(await findList()).getAllByRole('listitem') as [HTMLElement];
      return live;
    }

    async function openConfirmation(user: ReturnType<typeof renderApp>['user']) {
      const live = await findLiveRow();
      await user.click(within(live).getByRole('button', { name: 'Request deletion' }));
      return { live, confirmation: within(live).getByRole('region', { name: HEADING }) };
    }

    it('S05.4 AC1 opens the confirmation in the row with its h3 focused, the text and both buttons', async () => {
      const calls = requestHandlers(created);
      const { user } = renderApp(PAGE);

      const { live, confirmation } = await openConfirmation(user);

      expect(within(confirmation).getByRole('heading', { level: 3, name: HEADING })).toHaveFocus();
      expect(within(confirmation).getByText(TEXT)).toBeInTheDocument();
      expect(within(confirmation).getByRole('button', { name: 'Request deletion' })).toBeEnabled();
      expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeEnabled();
      // In place: the opening button is replaced by the confirmation.
      expect(within(live).getAllByRole('button', { name: 'Request deletion' })).toHaveLength(1);
      expect(calls).toEqual([]);
    });

    it('S05.4 AC1 Cancel closes the confirmation, sends nothing and returns the focus to "Request deletion"', async () => {
      const calls = requestHandlers(created);
      const { user } = renderApp(PAGE);

      const { live, confirmation } = await openConfirmation(user);
      await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }));

      expect(within(live).queryByRole('region', { name: HEADING })).toBeNull();
      expect(within(live).getByRole('button', { name: 'Request deletion' })).toHaveFocus();
      expect(calls).toEqual([]);
    });

    it('S05.4 AC1 Escape does the same as Cancel', async () => {
      const calls = requestHandlers(created);
      const { user } = renderApp(PAGE);

      const { live } = await openConfirmation(user);
      await user.keyboard('{Escape}');

      expect(within(live).queryByRole('region', { name: HEADING })).toBeNull();
      expect(within(live).getByRole('button', { name: 'Request deletion' })).toHaveFocus();
      expect(calls).toEqual([]);
    });

    it('S06.3 AC6 Escape closes after the focus left the confirmation, sends nothing and returns the focus', async () => {
      const calls = requestHandlers(created);
      const { user } = renderApp(PAGE);

      const { live } = await openConfirmation(user);
      const headerLink = screen.getByRole('link', { name: 'LabSafe' });
      headerLink.focus();
      expect(headerLink).toHaveFocus();
      await user.keyboard('{Escape}');

      expect(within(live).queryByRole('region', { name: HEADING })).toBeNull();
      expect(within(live).getByRole('button', { name: 'Request deletion' })).toHaveFocus();
      expect(calls).toEqual([]);
    });

    it('S06.3 AC6 Escape while Sending… does nothing', async () => {
      const calls = requestHandlers(async () => {
        await delay(100);
        return created();
      });
      const { user } = renderApp(PAGE);

      const { live, confirmation } = await openConfirmation(user);
      await user.click(within(confirmation).getByRole('button', { name: 'Request deletion' }));
      expect(within(confirmation).getByRole('button', { name: 'Sending…' })).toBeDisabled();
      await user.keyboard('{Escape}');

      expect(within(live).getByRole('region', { name: HEADING })).toBeInTheDocument();
      expect(within(confirmation).getByRole('button', { name: 'Sending…' })).toBeDisabled();
      expect(await within(live).findByText('Deletion requested')).toBeInTheDocument();
      expect(calls).toEqual([{ slug: 'rotary-evaporator', contentType: 'application/json' }]);
    });

    it('S05.4 AC1 shows "Sending…" with both buttons disabled, then "Deletion requested" and the status', async () => {
      const calls = requestHandlers(async () => {
        await delay(50);
        return created();
      });
      const { user } = renderApp(PAGE);

      const { live, confirmation } = await openConfirmation(user);
      await user.click(within(confirmation).getByRole('button', { name: 'Request deletion' }));

      expect(within(confirmation).getByRole('button', { name: 'Sending…' })).toBeDisabled();
      expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeDisabled();

      expect(await within(live).findByText('Deletion requested')).toBeInTheDocument();
      expect(within(live).getByRole('status')).toHaveTextContent(
        `Deletion of ${NAME} was requested.`,
      );
      expect(within(live).queryByRole('button', { name: 'Request deletion' })).toBeNull();
      expect(within(live).queryByRole('region', { name: HEADING })).toBeNull();
      expect(within(live).getByRole('link', { name: 'Suggest an update' })).toBeInTheDocument();
      expect(calls).toEqual([{ slug: 'rotary-evaporator', contentType: 'application/json' }]);
    });

    it('S05.4 AC1 shows a pending request as "Deletion requested" with no "Request deletion"', async () => {
      requestHandlers(created, { status: 'PENDING', reviewNote: null });
      renderApp(PAGE);

      const live = await findLiveRow();
      expect(within(live).getByText('Deletion requested')).toBeInTheDocument();
      expect(within(live).queryByRole('button', { name: 'Request deletion' })).toBeNull();
      expect(within(live).queryByRole('status')).toBeNull();
    });

    it('S05.4 AC1 gives an admin\'s own live row "Delete page" and never "Request deletion"', async () => {
      server.use(meHandler(adminUser), mySubmissionsHandler(liveSubmissionsFixture()));
      renderApp(PAGE);

      const live = await findLiveRow();
      expect(within(live).getByRole('button', { name: 'Delete page' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Request deletion' })).toBeNull();
    });

    it('S05.4 AC5 shows a rejected request with "Deletion request rejected", the note word for word and "Request deletion" again', async () => {
      const note = 'The instrument is still in room 1.02.\nCheck again next term.';
      const calls = requestHandlers(created, { status: 'REJECTED', reviewNote: note });
      const { user } = renderApp(PAGE);

      const live = await findLiveRow();
      expect(within(live).getByText('Deletion request rejected')).toBeInTheDocument();
      const shown = within(live).getByText(
        (_content, element) => element?.textContent === `Admin's note: ${note}`,
      );
      expect(shown).toHaveClass('whitespace-pre-wrap');
      expect(within(live).queryByText('Deletion requested')).toBeNull();

      await user.click(within(live).getByRole('button', { name: 'Request deletion' }));
      const confirmation = within(live).getByRole('region', { name: HEADING });
      await user.click(within(confirmation).getByRole('button', { name: 'Request deletion' }));

      expect(await within(live).findByText('Deletion requested')).toBeInTheDocument();
      expect(within(live).queryByText('Deletion request rejected')).toBeNull();
      expect(within(live).queryByText(/^Admin's note/)).toBeNull();
      expect(calls).toHaveLength(1);
    });

    it('S05.4 AC7 shows no "Request deletion" on rows without livePage', async () => {
      server.use(meHandler(approvedUser), mySubmissionsHandler(twoSubmissions));
      renderApp(PAGE);

      await findList();
      expect(screen.queryByRole('button', { name: 'Request deletion' })).toBeNull();
    });

    describe('S05.4 AC10 a failed request keeps the confirmation open with one alert', () => {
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
          () => errorResponse(403, 'FORBIDDEN', "Only the page's author can request its deletion."),
          "Only the page's author can request its deletion.",
        ],
        [
          '409',
          () =>
            errorResponse(
              409,
              'DELETION_ALREADY_REQUESTED',
              'Deletion has already been requested.',
            ),
          'Deletion has already been requested.',
        ],
        [
          '404',
          () => errorResponse(404, 'NOT_FOUND', 'Not found.'),
          'This page no longer exists. It may have been deleted.',
        ],
        [
          '500',
          () => errorResponse(500, 'INTERNAL_ERROR', 'Internal error.'),
          'Something went wrong on our side. Try again.',
        ],
        [
          'a body outside the contract',
          () => HttpResponse.json({ id: 'x' }, { status: 201 }),
          'Something went wrong on our side. Try again.',
        ],
      ];

      it.each(cases)('S05.4 AC10 %s', async (_label, respond, message) => {
        requestHandlers(respond);
        const { user } = renderApp(PAGE);

        const { live, confirmation } = await openConfirmation(user);
        await user.click(within(confirmation).getByRole('button', { name: 'Request deletion' }));

        expect(await within(confirmation).findByRole('alert')).toHaveTextContent(message);
        expect(screen.getAllByRole('alert')).toHaveLength(1);
        expect(
          within(confirmation).getByRole('button', { name: 'Request deletion' }),
        ).toBeEnabled();
        expect(within(confirmation).getByRole('button', { name: 'Cancel' })).toBeEnabled();
        expect(within(live).queryByText('Deletion requested')).toBeNull();
        expect(within(live).queryByRole('status')).toBeNull();
      });

      it('S05.4 AC10 a second try replaces the first alert, and Cancel then opens it clean', async () => {
        let call = 0;
        requestHandlers(() => {
          call += 1;
          return call === 1
            ? HttpResponse.error()
            : errorResponse(
                409,
                'DELETION_ALREADY_REQUESTED',
                'Deletion has already been requested.',
              );
        });
        const { user } = renderApp(PAGE);

        const { live, confirmation } = await openConfirmation(user);
        const send = within(confirmation).getByRole('button', { name: 'Request deletion' });
        await user.click(send);
        expect(await within(confirmation).findByRole('alert')).toHaveTextContent(
          "Couldn't reach LabSafe.",
        );
        await user.click(send);
        await waitFor(() =>
          expect(within(confirmation).getByRole('alert')).toHaveTextContent(
            'Deletion has already been requested.',
          ),
        );
        expect(screen.getAllByRole('alert')).toHaveLength(1);

        await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }));
        await user.click(within(live).getByRole('button', { name: 'Request deletion' }));
        expect(
          within(within(live).getByRole('region', { name: HEADING })).queryByRole('alert'),
        ).toBeNull();
      });
    });
  });
});

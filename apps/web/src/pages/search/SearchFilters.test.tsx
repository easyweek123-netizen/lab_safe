import { CATEGORIES, HAZARD_LEVELS, HAZARD_TYPES, PROTECTIVE_EQUIPMENT } from '@labsafe/shared';
import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import {
  errorResponse,
  INSTRUMENTS,
  metaListsFixture,
  publishedPageFixture,
  publishedPageHandler,
  searchResultsFixture,
  server,
} from '../../test/msw';
import { renderApp } from '../../test/render';

const BOX = 'Search by name, manufacturer or model';
const [autoclave, balance, rotavap] = searchResultsFixture.items;
const room1 = metaListsFixture.labRooms[0];
const room2 = metaListsFixture.labRooms[1];

type RecordedQuery = {
  q: string | null;
  category: string[];
  labRoomId: string[];
  hazard: string[];
  protectiveEquipment: string[];
  hazardLevel: string[];
};

function readQuery(url: string): RecordedQuery {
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

/** Every request to `GET /api/instruments`, with its query, answered by `answer`. */
function recordSearches(answer: (query: RecordedQuery) => Response | Promise<Response>) {
  const sent: RecordedQuery[] = [];
  server.use(
    http.get(INSTRUMENTS, ({ request }) => {
      const query = readQuery(request.url);
      sent.push(query);
      return answer(query);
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

async function openFilters(
  user: ReturnType<typeof renderApp>['user'],
  name: string | RegExp = 'Filters',
) {
  await user.click(screen.getByRole('button', { name }));
}

function group(name: string) {
  return screen.getByRole('group', { name });
}

function expectOptions(legend: string, labels: readonly string[]) {
  const boxes = within(group(legend)).getAllByRole('checkbox');
  expect(
    boxes.map((box) => (box as HTMLInputElement).labels?.[0]?.textContent?.trim() ?? ''),
  ).toEqual(labels);
  for (const box of boxes) {
    expect(box).not.toBeChecked();
  }
}

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('Search filters', () => {
  it('S06.2 AC1 shows "Filters" closed on load with no filter in the address', async () => {
    renderApp('/');
    await expectResultsShown('3 safety pages');

    const button = screen.getByRole('button', { name: 'Filters' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: 'Category' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
  });

  it('S06.2 AC1 opens the panel with the five groups in PRD order and nothing ticked', async () => {
    const { user } = renderApp('/');
    await expectResultsShown('3 safety pages');

    await openFilters(user);

    const button = screen.getByRole('button', { name: 'Filters' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls');

    expectOptions(
      'Category',
      CATEGORIES.map((item) => item.label),
    );
    expectOptions(
      'Lab room',
      metaListsFixture.labRooms.map((room) => `${room.name} (${room.code})`),
    );
    expectOptions(
      'Hazard type',
      HAZARD_TYPES.map((item) => item.label),
    );
    expectOptions(
      'Protective equipment',
      PROTECTIVE_EQUIPMENT.map((item) => item.label),
    );
    expectOptions(
      'Hazard level',
      HAZARD_LEVELS.map((item) => item.label),
    );

    const legends = screen
      .getAllByRole('group')
      .map((el) => el.querySelector('legend')?.textContent);
    expect(legends).toEqual([
      'Category',
      'Lab room',
      'Hazard type',
      'Protective equipment',
      'Hazard level',
    ]);
  });

  it('S06.2 AC1 opens the panel on load when the address holds a filter, and closes on press', async () => {
    const { user } = renderApp('/?category=HEATING_THERMAL');
    await expectResultsShown('3 safety pages');

    const button = screen.getByRole('button', { name: 'Filters (1)' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(
      within(group('Category')).getByRole('checkbox', { name: 'Heating & thermal' }),
    ).toBeChecked();

    await user.click(button);

    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: 'Category' })).not.toBeInTheDocument();
  });

  it('S06.2 AC1 shows "Loading filters…" for lab rooms while the other groups keep working', async () => {
    server.use(
      http.get('*/api/meta/lists', async () => {
        await delay('infinite');
        return HttpResponse.json(metaListsFixture);
      }),
    );
    const { user } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await openFilters(user);

    expect(screen.getByText('Loading filters…')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Lab room' })).not.toBeInTheDocument();
    expect(group('Category')).toBeInTheDocument();
    expect(group('Hazard type')).toBeInTheDocument();
    expect(group('Protective equipment')).toBeInTheDocument();
    expect(group('Hazard level')).toBeInTheDocument();
  });

  it('S06.2 AC1 shows the filters alert and Retry when lab rooms fail, keeping the other groups', async () => {
    server.use(http.get('*/api/meta/lists', () => HttpResponse.error()));
    const { user } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await openFilters(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't load the filters, try again.",
    );
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Lab room' })).not.toBeInTheDocument();
    expect(group('Category')).toBeInTheDocument();
    expect(group('Hazard level')).toBeInTheDocument();
  });

  it('S06.2 AC2 ticks update the results at once with any-within and all-across semantics', async () => {
    const sent = recordSearches((query) => {
      if (query.category.length === 1 && query.category[0] === 'HEATING_THERMAL') {
        return okAnswer(autoclave ? [autoclave] : []);
      }
      if (
        query.category.length === 2 &&
        query.hazardLevel.length === 0 &&
        query.category.includes('HEATING_THERMAL') &&
        query.category.includes('PRESSURE_VACUUM')
      ) {
        return okAnswer(autoclave && balance ? [autoclave, balance] : []);
      }
      if (
        query.category.length === 2 &&
        query.hazardLevel.includes('MEDIUM') &&
        query.hazardLevel.includes('HIGH')
      ) {
        return okAnswer(autoclave && rotavap ? [autoclave, rotavap] : []);
      }
      if (query.category.length === 1 && query.category[0] === 'PRESSURE_VACUUM') {
        return okAnswer(balance ? [balance] : []);
      }
      return okAnswer();
    });
    const { user, router } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await openFilters(user);

    await user.click(
      within(group('Category')).getByRole('checkbox', { name: 'Heating & thermal' }),
    );
    await expectResultsShown('1 safety page');
    expect(rowNames()).toEqual(['autoclave']);
    expect(sent.at(-1)?.category).toEqual(['HEATING_THERMAL']);

    await user.click(
      within(group('Category')).getByRole('checkbox', { name: 'Pressure & vacuum' }),
    );
    await expectResultsShown('2 safety pages');
    expect(sent.at(-1)?.category).toEqual(['HEATING_THERMAL', 'PRESSURE_VACUUM']);

    await user.click(within(group('Hazard level')).getByRole('checkbox', { name: 'Medium' }));
    await user.click(within(group('Hazard level')).getByRole('checkbox', { name: 'High' }));
    await expectResultsShown('2 safety pages');
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();
    expect(router.state.location.search).toBe(
      '?category=HEATING_THERMAL&category=PRESSURE_VACUUM&hazardLevel=MEDIUM&hazardLevel=HIGH',
    );
    expect(router.state.historyAction).toBe('REPLACE');
    expect(sent.at(-1)).toEqual({
      q: null,
      category: ['HEATING_THERMAL', 'PRESSURE_VACUUM'],
      labRoomId: [],
      hazard: [],
      protectiveEquipment: [],
      hazardLevel: ['MEDIUM', 'HIGH'],
    });

    await user.click(
      within(group('Category')).getByRole('checkbox', { name: 'Heating & thermal' }),
    );
    await waitFor(() => expect(sent.at(-1)?.category).toEqual(['PRESSURE_VACUUM']));
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();
  });

  it('S06.2 AC2 a filter change also applies the text in the box', async () => {
    const sent = recordSearches((query) =>
      query.q === 'evaporator' ? okAnswer(rotavap ? [rotavap] : []) : okAnswer(),
    );
    const { user, router } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await openFilters(user);

    await user.type(screen.getByRole('searchbox', { name: BOX }), '  evaporator  ');
    await user.click(
      within(group('Category')).getByRole('checkbox', { name: 'Heating & thermal' }),
    );

    await waitFor(() => expect(sent.at(-1)?.q).toBe('evaporator'));
    expect(sent.at(-1)?.category).toEqual(['HEATING_THERMAL']);
    expect(router.state.location.search).toBe('?q=evaporator&category=HEATING_THERMAL');
    // The address holds the trimmed draft, so the box follows it (as after Enter / "Search").
    expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('evaporator');
  });

  it('S06.2 AC2 Back from an opened result restores the ticked boxes, text, results and open panel', async () => {
    server.use(publishedPageHandler(publishedPageFixture));
    recordSearches((query) =>
      query.q === 'evaporator' && query.category.includes('SEPARATION_EVAPORATION')
        ? okAnswer(rotavap ? [rotavap] : [])
        : okAnswer(),
    );
    const { user, router } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await openFilters(user);
    await user.type(screen.getByRole('searchbox', { name: BOX }), 'evaporator');
    await user.click(
      within(group('Category')).getByRole('checkbox', { name: 'Separation & evaporation' }),
    );
    await expectResultsShown('1 safety page');

    await user.click(screen.getByRole('link', { name: 'Rotary evaporator' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Rotary evaporator' }),
    ).toBeInTheDocument();

    await act(() => router.navigate(-1));

    expect(router.state.location.search).toBe('?q=evaporator&category=SEPARATION_EVAPORATION');
    expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('evaporator');
    expect(screen.getByRole('button', { name: 'Filters (1)' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(
      within(group('Category')).getByRole('checkbox', { name: 'Separation & evaporation' }),
    ).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('1 safety page');
    expect(rowNames()).toEqual(['Rotary evaporator']);
  });

  it('S06.2 AC2 keeps every ticked box when a filtered search fails offline, then Retry restores results', async () => {
    onlineManager.setOnline(false);
    let online = false;
    const sent = recordSearches(() =>
      online ? okAnswer(autoclave ? [autoclave] : []) : HttpResponse.error(),
    );
    const { user } = renderApp('/?category=HEATING_THERMAL');

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load, try again.");
    expect(
      within(group('Category')).getByRole('checkbox', { name: 'Heating & thermal' }),
    ).toBeChecked();
    expect(sent[0]?.category).toEqual(['HEATING_THERMAL']);

    online = true;
    act(() => onlineManager.setOnline(true));
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    await expectResultsShown('1 safety page');
    expect(
      within(group('Category')).getByRole('checkbox', { name: 'Heating & thermal' }),
    ).toBeChecked();
  });

  it('S06.2 AC3 Clear all unticks every box, keeps the text, restores text-only results and focuses Filters', async () => {
    const sent = recordSearches((query) => {
      if (
        query.q === 'evaporator' &&
        query.category.length === 0 &&
        query.hazardLevel.length === 0
      ) {
        return okAnswer(rotavap ? [rotavap] : []);
      }
      if (query.q === 'evaporator') {
        return okAnswer(rotavap ? [rotavap] : []);
      }
      return okAnswer();
    });
    const { user, router } = renderApp(
      '/?q=evaporator&category=HEATING_THERMAL&category=PRESSURE_VACUUM&hazardLevel=HIGH',
    );
    await expectResultsShown('1 safety page');
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear all' }));

    expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: BOX })).toHaveValue('evaporator');
    expect(router.state.location.search).toBe('?q=evaporator');
    await expectResultsShown('1 safety page');
    expect(sent.at(-1)).toEqual({
      q: 'evaporator',
      category: [],
      labRoomId: [],
      hazard: [],
      protectiveEquipment: [],
      hazardLevel: [],
    });
    for (const box of within(group('Category')).getAllByRole('checkbox')) {
      expect(box).not.toBeChecked();
    }
    for (const box of within(group('Hazard level')).getAllByRole('checkbox')) {
      expect(box).not.toBeChecked();
    }
  });

  it('S06.2 AC3 Clear all is the first control in the panel and only shows while a filter is active', async () => {
    const { user } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await openFilters(user);

    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();

    await user.click(within(group('Hazard level')).getByRole('checkbox', { name: 'Low' }));
    const panel = document.getElementById(
      screen.getByRole('button', { name: 'Filters (1)' }).getAttribute('aria-controls') ?? '',
    );
    expect(panel?.querySelector('button')?.textContent).toBe('Clear all');
  });

  it('S06.2 AC6 a bad filter value in the address shows the search alert; Clear all brings results back', async () => {
    let allow = false;
    const sent = recordSearches((query) => {
      if (!allow && query.category.includes('LAB')) {
        return errorResponse(400, 'VALIDATION_FAILED', 'Validation failed');
      }
      return okAnswer();
    });
    const { user } = renderApp('/?category=HEATING_THERMAL&category=LAB');

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load, try again.");
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(sent[0]?.category).toEqual(['HEATING_THERMAL', 'LAB']);
    expect(
      within(group('Category')).getByRole('checkbox', { name: 'Heating & thermal' }),
    ).toBeChecked();

    allow = true;
    await user.click(screen.getByRole('button', { name: 'Clear all' }));

    await expectResultsShown('3 safety pages');
    expect(sent.at(-1)?.category).toEqual([]);
  });

  it('S06.2 AC7 announces the new count through Searching… and keeps focus on the checkbox', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const sent = recordSearches(async (query) => {
      if (query.hazardLevel.includes('HIGH')) {
        await gate;
        return okAnswer(autoclave ? [autoclave] : []);
      }
      return okAnswer();
    });
    const { user } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await openFilters(user);

    const checkbox = within(group('Hazard level')).getByRole('checkbox', { name: 'High' });
    await user.click(checkbox);

    expect(await screen.findByRole('status')).toHaveTextContent('Searching…');
    expect(checkbox).toHaveFocus();

    release?.();
    await expectResultsShown('1 safety page');
    expect(checkbox).toHaveFocus();
    expect(sent.at(-1)?.hazardLevel).toEqual(['HIGH']);
  });

  it('S06.2 AC2 uses lab room and hazard filters with repeated keys in the request', async () => {
    if (!room1 || !room2) throw new Error('fixture has two rooms');
    const sent = recordSearches(() => okAnswer());
    const { user, router } = renderApp('/');
    await expectResultsShown('3 safety pages');
    await openFilters(user);

    await user.click(
      within(group('Lab room')).getByRole('checkbox', {
        name: `${room1.name} (${room1.code})`,
      }),
    );
    await user.click(
      within(group('Lab room')).getByRole('checkbox', {
        name: `${room2.name} (${room2.code})`,
      }),
    );
    await user.click(within(group('Hazard type')).getByRole('checkbox', { name: 'Laser' }));
    await user.click(
      within(group('Protective equipment')).getByRole('checkbox', { name: 'Face shield' }),
    );

    await waitFor(() => expect(sent.at(-1)?.labRoomId).toEqual([room1.id, room2.id]));
    expect(sent.at(-1)).toMatchObject({
      hazard: ['LASER'],
      protectiveEquipment: ['FACE_SHIELD'],
    });
    expect(router.state.location.search).toContain(`labRoomId=${room1.id}`);
    expect(router.state.location.search).toContain(`labRoomId=${room2.id}`);
    expect(router.state.location.search).toContain('hazard=LASER');
    expect(router.state.location.search).toContain('protectiveEquipment=FACE_SHIELD');
    expect(screen.getByRole('button', { name: 'Filters (3)' })).toBeInTheDocument();
  });
});

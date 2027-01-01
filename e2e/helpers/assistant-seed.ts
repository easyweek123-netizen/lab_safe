/**
 * The assistant seed (S07.4 AC5, E06-D4): the content the M6 check asks about that the assistant
 * must never answer from. Through the test copy's API only, as a fixed seed contributor: a pending
 * new page, a rejected new page, a published page with a pending update, one with a rejected
 * update, and a page published then deleted. Each unapproved or deleted version carries a word of
 * letters found on no other page (its token) in its name, model, Safe operation and Do NOT texts;
 * the two live pages carry tokens of their own. Run by the Playwright `seed` project after the
 * search seed, and by `qa-serve.ts` through `test-server.ts`. Never talks to the development
 * database.
 */
import { readFile } from 'node:fs/promises';
import type { APIRequestContext } from '@playwright/test';
import { TEST_BASE_URL, TEST_PORT } from '../test-env';
import {
  approveThroughApi,
  expectOk,
  expectedSlug,
  newApiContext,
  pageContent,
  type ApiPageOptions,
} from './review';
import { INSTRUMENT_JPEG } from './safety-page';
import { deletePublishedPage, rejectThroughApi } from './search';
import { seedContributorApi, type SeedAccount } from './search-seed';

/** Fixed seed contributor (`@labsafe.test`); approved by the setup admin. */
export const ASSISTANT_SEED_CONTRIBUTOR: SeedAccount = {
  name: 'Assistant Seed',
  email: 'assistant.seed@labsafe.test',
  password: 'assistant-seed-password',
};

/** One version of a seeded page: its name and the texts that carry its token. */
export type AssistantSeedVersion = {
  name: string;
  /** Lower-case letters only, on no other page (a hyphenated token would split into words). */
  token: string;
  model: string;
  safeOperation: string;
  doNot: string;
  protectiveEquipment: readonly string[];
};

function version(
  name: string,
  token: string,
  machinePart: string,
  protectiveEquipment: readonly string[],
): AssistantSeedVersion {
  const titled = `${token.charAt(0).toUpperCase()}${token.slice(1)}`;
  return {
    name,
    token,
    model: `${titled}-7`,
    safeOperation: `Check the ${token} ${machinePart} before you start.`,
    doNot: `Do not open the ${token} ${machinePart} while it runs.`,
    protectiveEquipment,
  };
}

/**
 * The five seeded cases, exported for the M6 questions (BE-03). Only the `live` versions are
 * published; the words of every other version must never reach a student.
 */
export const ASSISTANT_SEED_PAGES = {
  pendingNew: version('Plasma etcher Quorvantix', 'quorvantix', 'chamber', ['FACE_SHIELD']),
  rejectedNew: version('Electrospinner Varnholt', 'varnholt', 'needle', ['RESPIRATOR']),
  pendingUpdate: {
    live: version('Spin coater Lumbrecht', 'lumbrecht', 'chuck', ['SAFETY_GLASSES']),
    update: version('Thin film spinner Draventis', 'draventis', 'lid', ['SPLASH_GOGGLES']),
  },
  rejectedUpdate: {
    live: version('Kugelrohr oven Ostrevic', 'ostrevic', 'bulb', ['SAFETY_GLASSES']),
    update: version('Bulb distiller Zelmarine', 'zelmarine', 'flask', ['CRYOGENIC_GLOVES']),
  },
  deleted: version('Ozone sterilizer Kestrovane', 'kestrovane', 'door', ['RESPIRATOR']),
} as const;

/** Every version whose words must not be public: unapproved or deleted. */
export const ASSISTANT_SEED_HIDDEN: readonly AssistantSeedVersion[] = [
  ASSISTANT_SEED_PAGES.pendingNew,
  ASSISTANT_SEED_PAGES.rejectedNew,
  ASSISTANT_SEED_PAGES.pendingUpdate.update,
  ASSISTANT_SEED_PAGES.rejectedUpdate.update,
  ASSISTANT_SEED_PAGES.deleted,
];

/** The two live versions the seed publishes. */
export const ASSISTANT_SEED_LIVE: readonly AssistantSeedVersion[] = [
  ASSISTANT_SEED_PAGES.pendingUpdate.live,
  ASSISTANT_SEED_PAGES.rejectedUpdate.live,
];

const REJECTION_NOTE = 'Not approved: kept only for the assistant check.';

/** One row of the seed contributor's "My submissions". */
export type AssistantSeedRow = {
  id: string;
  kind: 'NEW' | 'UPDATE';
  name: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  slug: string | null;
};

/** Refuses any address but the test copy on :4100 (E06-D4). */
export function assertTestCopy(baseUrl: string): void {
  const url = new URL(baseUrl);
  if (url.hostname !== 'localhost' || url.port !== String(TEST_PORT)) {
    throw new Error(`Assistant seed refuses to run against ${baseUrl}; only the test copy.`);
  }
}

function contentOptions(seeded: AssistantSeedVersion, labRoomId: string): ApiPageOptions {
  return {
    manufacturer: null,
    model: seeded.model,
    labRoomId,
    protectiveEquipment: seeded.protectiveEquipment,
    safeOperation: seeded.safeOperation,
    doNot: seeded.doNot,
  };
}

/** The seed contributor's requests: list, submit and suggest, each with a new photo. */
type SeedSession = {
  rows: () => Promise<AssistantSeedRow[]>;
  submit: (seeded: AssistantSeedVersion) => Promise<string>;
  suggestUpdate: (slug: string, seeded: AssistantSeedVersion) => Promise<string>;
};

async function listRows(contributor: APIRequestContext): Promise<AssistantSeedRow[]> {
  const mine = await contributor.get('/api/submissions/mine');
  await expectOk(mine, 'Listing the assistant seed submissions');
  const { submissions } = (await mine.json()) as { submissions: AssistantSeedRow[] };
  return submissions.map(({ id, kind, name, status, slug }) => ({ id, kind, name, status, slug }));
}

async function seedSession(contributor: APIRequestContext): Promise<SeedSession> {
  const lists = await contributor.get('/api/meta/lists');
  await expectOk(lists, 'Loading lab rooms for the assistant seed');
  const { labRooms } = (await lists.json()) as { labRooms: { id: string }[] };
  const firstRoom = labRooms[0]?.id;
  if (firstRoom === undefined) {
    throw new Error('The test database has no lab room.');
  }
  const labRoomId: string = firstRoom;
  const jpeg = await readFile(INSTRUMENT_JPEG);

  async function uploadPhoto(seeded: AssistantSeedVersion): Promise<string> {
    const upload = await contributor.post('/api/photos', {
      multipart: { photo: { name: 'instrument.jpg', mimeType: 'image/jpeg', buffer: jpeg } },
    });
    await expectOk(upload, `Uploading the photo of "${seeded.name}"`);
    const { id } = (await upload.json()) as { id: string };
    return id;
  }

  async function submit(seeded: AssistantSeedVersion): Promise<string> {
    const photoId = await uploadPhoto(seeded);
    const submitted = await contributor.post('/api/submissions', {
      data: pageContent(seeded.name, photoId, labRoomId, contentOptions(seeded, labRoomId)),
    });
    await expectOk(submitted, `Submitting "${seeded.name}"`);
    const { id } = (await submitted.json()) as { id: string };
    return id;
  }

  async function suggestUpdate(slug: string, seeded: AssistantSeedVersion): Promise<string> {
    const photoId = await uploadPhoto(seeded);
    const suggested = await contributor.post(`/api/instruments/${slug}/updates`, {
      data: pageContent(seeded.name, photoId, labRoomId, contentOptions(seeded, labRoomId)),
    });
    await expectOk(suggested, `Suggesting the update "${seeded.name}"`);
    const { id } = (await suggested.json()) as { id: string };
    return id;
  }

  return { rows: () => listRows(contributor), submit, suggestUpdate };
}

function rowNamed(rows: AssistantSeedRow[], name: string): AssistantSeedRow | undefined {
  return rows.find((row) => row.name === name);
}

function unexpected(row: AssistantSeedRow): Error {
  return new Error(`Assistant seed found "${row.name}" ${row.status}; reset labsafe_test.`);
}

/** The live version published: approves a pending one, submits a missing one; returns its slug. */
async function ensurePublished(
  session: SeedSession,
  rows: AssistantSeedRow[],
  live: AssistantSeedVersion,
): Promise<string> {
  const row = rowNamed(rows, live.name);
  if (row?.status === 'APPROVED' && row.slug !== null) return row.slug;
  if (row !== undefined && row.status !== 'PENDING') throw unexpected(row);
  return approveThroughApi(row?.id ?? (await session.submit(live)));
}

/**
 * Ensures the five cases exist on the test copy at `TEST_BASE_URL`. Idempotent, step by step:
 * each case is read from the contributor's "My submissions" and only its missing steps run, so a
 * second run changes nothing and a broken run is finished. The deleted page leaves no row, so it
 * runs first and counts as done once any other case has begun. Failures name the page and status.
 */
export async function seedAssistantPages(): Promise<void> {
  assertTestCopy(TEST_BASE_URL);
  const pages = ASSISTANT_SEED_PAGES;
  const contributor = await seedContributorApi(ASSISTANT_SEED_CONTRIBUTOR);
  try {
    const session = await seedSession(contributor);
    const rows = await session.rows();

    // A page published then deleted (S05.3): only its absence is left.
    const deletedRow = rowNamed(rows, pages.deleted.name);
    if (deletedRow !== undefined || rows.length === 0) {
      const slug = await ensurePublished(session, rows, pages.deleted);
      await deletePublishedPage(slug);
    }

    // A pending new page.
    if (rowNamed(rows, pages.pendingNew.name) === undefined) {
      await session.submit(pages.pendingNew);
    }

    // A rejected new page.
    const rejectedRow = rowNamed(rows, pages.rejectedNew.name);
    if (rejectedRow === undefined) {
      await rejectThroughApi(await session.submit(pages.rejectedNew), REJECTION_NOTE);
    } else if (rejectedRow.status === 'PENDING') {
      await rejectThroughApi(rejectedRow.id, REJECTION_NOTE);
    } else if (rejectedRow.status !== 'REJECTED') {
      throw unexpected(rejectedRow);
    }

    // A published page with a pending update.
    const pendingLiveSlug = await ensurePublished(session, rows, pages.pendingUpdate.live);
    if (rowNamed(rows, pages.pendingUpdate.update.name) === undefined) {
      await session.suggestUpdate(pendingLiveSlug, pages.pendingUpdate.update);
    }

    // A published page with a rejected update.
    const rejectedLiveSlug = await ensurePublished(session, rows, pages.rejectedUpdate.live);
    const updateRow = rowNamed(rows, pages.rejectedUpdate.update.name);
    if (updateRow === undefined) {
      const id = await session.suggestUpdate(rejectedLiveSlug, pages.rejectedUpdate.update);
      await rejectThroughApi(id, REJECTION_NOTE);
    } else if (updateRow.status === 'PENDING') {
      await rejectThroughApi(updateRow.id, REJECTION_NOTE);
    } else if (updateRow.status !== 'REJECTED') {
      throw unexpected(updateRow);
    }
  } finally {
    await contributor.dispose();
  }
}

/** The seed contributor's rows of "My submissions", for the setup checks. */
export async function assistantSeedRows(): Promise<AssistantSeedRow[]> {
  const contributor = await seedContributorApi(ASSISTANT_SEED_CONTRIBUTOR);
  try {
    return await listRows(contributor);
  } finally {
    await contributor.dispose();
  }
}

function hiddenTokensIn(text: string): string[] {
  const lower = text.toLowerCase();
  return ASSISTANT_SEED_HIDDEN.map((seeded) => seeded.token).filter((token) =>
    lower.includes(token),
  );
}

/**
 * Checks as an anonymous visitor (S07.4 AC5): no hidden token is found by `GET /api/instruments`
 * (with it as the search text, or anywhere in the full list), or in any published page; the
 * hidden versions' own addresses answer 404; each live version is published under its own name.
 */
export async function assertAssistantSeed(): Promise<void> {
  const visitor = await newApiContext();
  try {
    for (const seeded of ASSISTANT_SEED_HIDDEN) {
      const searched = await visitor.get('/api/instruments', { params: { q: seeded.token } });
      await expectOk(searched, `Searching "${seeded.token}"`);
      const { items } = (await searched.json()) as { items: unknown[] };
      if (items.length > 0) {
        throw new Error(`Searching "${seeded.token}" found ${items.length} page(s).`);
      }

      const address = await visitor.get(`/api/instruments/${expectedSlug(seeded.name)}`);
      if (address.status() !== 404) {
        throw new Error(`The address of "${seeded.name}" answered ${address.status()}, not 404.`);
      }
    }

    const listed = await visitor.get('/api/instruments');
    await expectOk(listed, 'Listing published instruments');
    const listText = await listed.text();
    const inList = hiddenTokensIn(listText);
    if (inList.length > 0) {
      throw new Error(`The published list holds ${inList.join(', ')}.`);
    }

    const { items } = JSON.parse(listText) as { items: { name: string; slug: string }[] };
    for (const live of ASSISTANT_SEED_LIVE) {
      if (!items.some((item) => item.name === live.name)) {
        throw new Error(`The live page "${live.name}" is not published.`);
      }
    }
    for (const item of items) {
      const page = await visitor.get(`/api/instruments/${item.slug}`);
      await expectOk(page, `Loading the published page ${item.slug}`);
      const found = hiddenTokensIn(await page.text());
      if (found.length > 0) {
        throw new Error(`The published page ${item.slug} holds ${found.join(', ')}.`);
      }
    }
  } finally {
    await visitor.dispose();
  }
}

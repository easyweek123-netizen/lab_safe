/**
 * The real model's settings for a test copy (S07.4 AC4, AC6, E07-D6): the only code that reads
 * `.env`. It parses the given file with Node's `util.parseEnv` and keeps only `AI_BASE_URL`,
 * `AI_API_KEY` and `AI_MODEL`, with `AI_PROVIDER` set to `openai-compatible`; every other line of
 * `.env` (the development database, the admin, the limits) is dropped, so a test copy keeps the
 * test settings of `TEST_ENV`. Nothing here prints or logs the key.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

/** The repository's `.env`, read only by the real-model commands. */
export const REPOSITORY_ENV_PATH = resolve(import.meta.dirname, '../../.env');

/** The commands that run a test copy with the real model, and their refusal without a key. */
const REFUSALS = {
  'qa:serve:ai': 'pnpm qa:serve:ai needs AI_API_KEY in .env (see .env.example).',
  'eval:assistant':
    'pnpm eval:assistant needs AI_API_KEY in .env (see .env.example). No question was asked.',
} as const;

export type RealAiCommand = keyof typeof REFUSALS;

export function isRealAiCommand(value: string | undefined): value is RealAiCommand {
  return value !== undefined && Object.hasOwn(REFUSALS, value);
}

/** The settings a real-model test copy takes from `.env`; the others stay the server's defaults. */
export type RealAiSettings = {
  AI_PROVIDER: 'openai-compatible';
  AI_API_KEY: string;
  AI_BASE_URL?: string;
  AI_MODEL?: string;
};

export type RealAiEnv = { ok: true; settings: RealAiSettings } | { ok: false; message: string };

/** The one-line refusal of `command` when `.env` or its key is missing; names only the setting. */
export function realAiRefusal(command: RealAiCommand): string {
  return REFUSALS[command];
}

function hasText(value: string | undefined): value is string {
  return value !== undefined && value.trim().length > 0;
}

/** The file's text, or undefined when there is no file. Any other read error is passed on. */
function readIfExists(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
    throw error;
  }
}

/**
 * Reads the `.env` at `envPath` for `command`: its `AI_` settings, or the refusal when there is
 * no file or no key in it. An empty (or blank) key counts as none, as in the server's config; an
 * empty `AI_BASE_URL` or `AI_MODEL` is left out, so the server's default applies.
 */
export function readRealAiEnv(envPath: string, command: RealAiCommand): RealAiEnv {
  const content = readIfExists(envPath);
  if (content === undefined) return { ok: false, message: realAiRefusal(command) };

  const parsed = parseEnv(content);
  const key = parsed.AI_API_KEY;
  if (!hasText(key)) return { ok: false, message: realAiRefusal(command) };

  const settings: RealAiSettings = { AI_PROVIDER: 'openai-compatible', AI_API_KEY: key };
  if (hasText(parsed.AI_BASE_URL)) settings.AI_BASE_URL = parsed.AI_BASE_URL;
  if (hasText(parsed.AI_MODEL)) settings.AI_MODEL = parsed.AI_MODEL;
  return { ok: true, settings };
}

/**
 * S07.4 AC4 (E07-D6): what `pnpm qa:serve:ai` takes from `.env`, and its refusal without a key.
 * Every test writes its own temporary `.env`; none reads the repository's `.env`, starts a server,
 * opens a browser or calls the real model. The key in these files is made up.
 */
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { readRealAiEnv, realAiRefusal } from '../helpers/real-ai-env';
import { testServerEnv } from '../helpers/test-server';
import { TEST_ENV } from '../test-env';

const REPOSITORY_ROOT = resolve(import.meta.dirname, '../..');
const MADE_UP_KEY = 'gsk_made-up-key-for-tests-0123456789';
const QA_SERVE_AI_REFUSAL = 'pnpm qa:serve:ai needs AI_API_KEY in .env (see .env.example).';

let folder: string;

test.beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'labsafe-real-ai-env-'));
});

test.afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

async function envFile(content: string): Promise<string> {
  const path = join(folder, '.env');
  await writeFile(path, content);
  return path;
}

/** Runs `e2e/check-real-ai.ts` as `pnpm qa:serve:ai` does, with the given `.env` path. */
function runCheck(envPath: string) {
  const result = spawnSync(
    join(REPOSITORY_ROOT, 'node_modules/.bin/tsx'),
    ['e2e/check-real-ai.ts', 'qa:serve:ai', envPath],
    { cwd: REPOSITORY_ROOT, encoding: 'utf8', env: { PATH: process.env.PATH } },
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test('S07.4 AC4 refuses with the one message when there is no .env', () => {
  expect(realAiRefusal('qa:serve:ai')).toBe(QA_SERVE_AI_REFUSAL);
  expect(readRealAiEnv(join(folder, '.env'), 'qa:serve:ai')).toEqual({
    ok: false,
    message: QA_SERVE_AI_REFUSAL,
  });
});

test('S07.4 AC4 refuses when .env has no key, an empty key or a key of spaces', async () => {
  for (const content of [
    'NODE_ENV=development\nAI_PROVIDER=openai-compatible\nAI_MODEL=openai/gpt-oss-120b\n',
    'AI_API_KEY=\n',
    'AI_API_KEY="   "\n',
  ]) {
    expect(readRealAiEnv(await envFile(content), 'qa:serve:ai')).toEqual({
      ok: false,
      message: QA_SERVE_AI_REFUSAL,
    });
  }
});

test('S07.4 AC4 takes only AI_BASE_URL, AI_API_KEY and AI_MODEL from .env and sets AI_PROVIDER to openai-compatible', async () => {
  const path = await envFile(
    [
      'NODE_ENV=production',
      'DATABASE_URL=postgres://labsafe:labsafe@localhost:5442/labsafe',
      'BOOTSTRAP_ADMIN_EMAIL=admin@example.com',
      'AI_PROVIDER=fake',
      'AI_BASE_URL=https://models.example.test/v1',
      `AI_API_KEY=${MADE_UP_KEY}`,
      'AI_MODEL=example/model-1',
      'AI_HOURLY_LIMIT=1',
      'AI_TIMEOUT_MS=100',
      '',
    ].join('\n'),
  );
  expect(readRealAiEnv(path, 'qa:serve:ai')).toEqual({
    ok: true,
    settings: {
      AI_PROVIDER: 'openai-compatible',
      AI_BASE_URL: 'https://models.example.test/v1',
      AI_API_KEY: MADE_UP_KEY,
      AI_MODEL: 'example/model-1',
    },
  });

  // Without AI_BASE_URL and AI_MODEL (or with them empty) the server's defaults apply.
  const keyOnly = await envFile(`AI_API_KEY=${MADE_UP_KEY}\nAI_MODEL=\n`);
  expect(readRealAiEnv(keyOnly, 'qa:serve:ai')).toEqual({
    ok: true,
    settings: { AI_PROVIDER: 'openai-compatible', AI_API_KEY: MADE_UP_KEY },
  });
});

test('S07.4 AC4 the real-model test copy keeps every other setting from TEST_ENV and drops the shell AI_ settings', () => {
  const shell = {
    PATH: '/usr/bin',
    DATABASE_URL: 'postgres://labsafe:labsafe@localhost:5442/labsafe',
    AI_BASE_URL: 'https://shell.example.test/v1',
    AI_API_KEY: 'shell-key',
    AI_MODEL: 'shell/model',
  };
  const env = testServerEnv(shell, { AI_PROVIDER: 'openai-compatible', AI_API_KEY: MADE_UP_KEY });
  expect(env).toEqual({
    PATH: '/usr/bin',
    ...TEST_ENV,
    AI_PROVIDER: 'openai-compatible',
    AI_API_KEY: MADE_UP_KEY,
  });
  expect(env.DATABASE_URL).toBe('postgres://labsafe:labsafe@localhost:5443/labsafe_test');

  // Without the real model, as before: the shell, then the test settings with the stand-in model.
  expect(testServerEnv(shell)).toEqual({ ...shell, ...TEST_ENV });
  expect(testServerEnv(shell).AI_PROVIDER).toBe('fake');
});

test('S07.4 AC4 the key check exits 1 with the message, and 0 without printing the key', async () => {
  const missing = runCheck(join(folder, '.env'));
  expect(missing.status).toBe(1);
  expect(missing.stderr).toBe(`${QA_SERVE_AI_REFUSAL}\n`);
  expect(missing.stdout).toBe('');

  const withKey = runCheck(await envFile(`AI_API_KEY=${MADE_UP_KEY}\n`));
  expect(withKey.status).toBe(0);
  expect(`${withKey.stdout}${withKey.stderr}`).not.toContain(MADE_UP_KEY);
});

test('S07.4 AC4 pnpm qa:serve:ai checks the key before it builds or touches the database', async () => {
  const manifest = JSON.parse(await readFile(join(REPOSITORY_ROOT, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>;
  };
  expect(manifest.scripts['qa:serve:ai']).toBe(
    'tsx e2e/check-real-ai.ts qa:serve:ai && pnpm build && pnpm test:db:prepare && tsx e2e/qa-serve.ts --real-ai',
  );
});

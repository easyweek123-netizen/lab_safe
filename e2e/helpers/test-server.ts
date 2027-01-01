/**
 * The test copy's start, health, seed and stop steps (S07.4), shared by `e2e/qa-serve.ts` and the
 * real-model commands: the built app on :4100 with `TEST_ENV`, so its database is always
 * `labsafe_test`. Run from the repository root, so the relative paths in `TEST_ENV` resolve.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { constants } from 'node:os';
import { TEST_BASE_URL, TEST_ENV } from '../test-env';
import { seedAssistantPages } from './assistant-seed';
import type { RealAiSettings } from './real-ai-env';
import { seedSearchPages } from './search-seed';

export const HEALTH_URL = `${TEST_BASE_URL}/api/health`;

const POLL_INTERVAL_MS = 250;

/** The `AI_` settings a real-model test copy takes only from `.env`, never from the shell. */
const REAL_AI_NAMES = ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL'] as const;

export type TestServerEnv = Record<string, string | undefined>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** True when the health endpoint answers 200. Any network error counts as "not yet". */
export async function isTestServerHealthy(): Promise<boolean> {
  try {
    const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(1_000) });
    return response.status === 200;
  } catch {
    return false;
  }
}

/**
 * The test copy's environment: the shell's, then `TEST_ENV` (the test values always win). With
 * `realAi`, the shell's `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` are dropped and the settings
 * from `.env` (`readRealAiEnv`) are laid over `TEST_ENV`, so only `AI_PROVIDER` and those three
 * change; without it the stand-in model runs, as before.
 */
export function testServerEnv(shell: TestServerEnv, realAi?: RealAiSettings): TestServerEnv {
  if (realAi === undefined) return { ...shell, ...TEST_ENV };
  const base = { ...shell };
  for (const name of REAL_AI_NAMES) delete base[name];
  return { ...base, ...TEST_ENV, ...realAi };
}

/** Starts the built app with `env`; its output goes to this terminal. */
export function startTestServer(env: TestServerEnv): ChildProcess {
  return spawn(process.execPath, ['apps/api/dist/main.js'], { env, stdio: 'inherit' });
}

/**
 * Polls the health endpoint until it answers, `timeoutMs` passes, or `stopped()` turns true (the
 * caller's own state: the child exited or a stop was asked for).
 */
export async function waitForTestServer(
  timeoutMs: number,
  stopped: () => boolean,
): Promise<'healthy' | 'timed-out' | 'stopped'> {
  const deadline = Date.now() + timeoutMs;
  while (!stopped()) {
    if (await isTestServerHealthy()) return stopped() ? 'stopped' : 'healthy';
    if (Date.now() >= deadline) return 'timed-out';
    await sleep(POLL_INTERVAL_MS);
  }
  return 'stopped';
}

/**
 * Runs both seeds through the test copy's API: the ≥ 50 search pages (S06.4), then the assistant
 * seed's unapproved and deleted pages (S07.4 AC5). A failure says which seed failed.
 */
export async function seedTestServer(): Promise<void> {
  for (const [what, seed] of [
    ['Search seed', seedSearchPages],
    ['Assistant seed', seedAssistantPages],
  ] as const) {
    try {
      await seed();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`${what} failed: ${detail}`, { cause: error });
    }
  }
}

/** Asks the test copy to stop; its exit is reported through the child's `exit` event. */
export function stopTestServer(child: ChildProcess, signal: NodeJS.Signals = 'SIGTERM'): void {
  child.kill(signal);
}

/** The exit code to pass on: the child's own code, or 128 + the signal number that stopped it. */
export function exitCodeOf(code: number | null, signal: NodeJS.Signals | null): number {
  if (code !== null) return code;
  if (signal !== null) return 128 + (constants.signals[signal] ?? 0);
  return 1;
}

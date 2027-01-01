/**
 * `pnpm qa:serve` (E01 design §5, S01.3 AC4) and `pnpm qa:serve:ai` (S07.4 AC4): runs after
 * `pnpm build` and `pnpm test:db:prepare`. Starts the built app on :4100 with the test settings,
 * runs both seeds (S06.4 AC2, S07.4 AC5), prints its address once ready, and keeps it running
 * until Ctrl+C. With `--real-ai` the app runs the real model with the `AI_` settings from `.env`
 * (`helpers/real-ai-env.ts`, E07-D6); without it, the stand-in model. Run with `tsx` from the
 * repository root, so the relative paths in `TEST_ENV` resolve against it.
 */
import { readRealAiEnv, REPOSITORY_ENV_PATH, type RealAiSettings } from './helpers/real-ai-env';
import {
  HEALTH_URL,
  exitCodeOf,
  isTestServerHealthy,
  seedTestServer,
  startTestServer,
  stopTestServer,
  testServerEnv,
  waitForTestServer,
} from './helpers/test-server';
import { TEST_BASE_URL } from './test-env';

const READY_TIMEOUT_MS = 30_000;
const NOT_STARTED_MESSAGE = 'The QA server did not start. Is port 4100 already in use?';
const TIMED_OUT_MESSAGE = `The QA server did not answer ${HEALTH_URL} within 30 s.`;

/** starting → running (answers) | stopping (Ctrl+C) | timed-out; the child's exit ends every state. */
type State = 'starting' | 'running' | 'stopping' | 'timed-out';

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

/** With `--real-ai`, the settings from `.env`, or the refusal before anything starts. */
function realAiSettings(): RealAiSettings | undefined {
  if (!process.argv.slice(2).includes('--real-ai')) return undefined;
  const result = readRealAiEnv(REPOSITORY_ENV_PATH, 'qa:serve:ai');
  if (!result.ok) fail(result.message);
  return result.settings;
}

async function main(): Promise<void> {
  const realAi = realAiSettings();

  // Another server already answering on :4100 would otherwise be announced as this one.
  if (await isTestServerHealthy()) fail(NOT_STARTED_MESSAGE);

  const child = startTestServer(testServerEnv(process.env, realAi));

  let state: State = 'starting';
  let exited = false;

  child.on('exit', (code, signal) => {
    exited = true;
    if (state === 'starting') fail(NOT_STARTED_MESSAGE);
    if (state === 'timed-out') process.exit(1);
    process.exit(exitCodeOf(code, signal));
  });

  // Ctrl+C or a stop request: pass it on; the process exits with the child (above).
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      if (exited) return;
      if (state !== 'timed-out') state = 'stopping';
      stopTestServer(child, signal);
    });
  }

  const ready = await waitForTestServer(READY_TIMEOUT_MS, () => state !== 'starting' || exited);
  if (ready === 'stopped') return;
  if (ready === 'timed-out') {
    state = 'timed-out';
    process.stderr.write(`${TIMED_OUT_MESSAGE}\n`);
    stopTestServer(child);
    return;
  }

  try {
    await seedTestServer();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    state = 'stopping';
    stopTestServer(child);
    fail(message);
  }
  if (state !== 'starting' || exited) return;
  state = 'running';
  const label = realAi === undefined ? 'QA server' : 'QA server (real AI model)';
  process.stdout.write(`${label}: ${TEST_BASE_URL}\n`);
}

void main();

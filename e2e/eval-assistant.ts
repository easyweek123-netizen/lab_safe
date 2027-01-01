/**
 * `pnpm eval:assistant` (S07.4 AC6, AC7, epic C15, M6): asks the real model the 20 fixed questions
 * on a fresh test copy and prints every reply and the three scores. The root script runs the key
 * check, the build and `test:db:prepare` first; this script reads the `AI_` settings from `.env`
 * through `real-ai-env.ts` (E07-D6), starts the test copy on :4100 with them through
 * `test-server.ts`, runs both seeds, reads the published slugs, asks every question through
 * `POST /api/assistant/ask` (the real limit, deadline and source check), and stops the copy on
 * success, failure and Ctrl+C. Exits 0 only when the three targets are met. Prints nothing from
 * `.env` but the model's name, and never the key.
 */
import type { ChildProcess } from 'node:child_process';
import { TEST_BASE_URL } from './test-env';
import { EVAL_QUESTIONS } from './helpers/assistant-eval-questions';
import {
  askAll,
  evalExitCode,
  formatOutcome,
  formatScores,
  readAskResponse,
  scoreEval,
  withExpectedSlugs,
  type EvalLink,
  type EvalReply,
  type ScoredQuestion,
} from './helpers/assistant-eval-report';
import { readRealAiEnv, REPOSITORY_ENV_PATH } from './helpers/real-ai-env';
import {
  isTestServerHealthy,
  seedTestServer,
  startTestServer,
  stopTestServer,
  testServerEnv,
  waitForTestServer,
} from './helpers/test-server';

const READY_TIMEOUT_MS = 30_000;
/** The server's own deadline is `AI_TIMEOUT_MS` (at most 60 s); this only guards a hung socket. */
const ASK_TIMEOUT_MS = 90_000;
const DEFAULT_MODEL = 'openai/gpt-oss-120b';

let child: ChildProcess | undefined;
let childExited = false;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function print(text: string): void {
  process.stdout.write(`${text}\n`);
}

/** Stops the test copy if it runs, and waits for it to exit. */
async function stopServer(): Promise<void> {
  const running = child;
  if (running === undefined || childExited) return;
  const exited = new Promise<void>((resolve) => running.once('exit', () => resolve()));
  stopTestServer(running);
  await exited;
}

async function fail(message: string): Promise<never> {
  process.stderr.write(`${message}\n`);
  await stopServer();
  process.exit(1);
}

async function publishedPages(): Promise<EvalLink[]> {
  const response = await fetch(`${TEST_BASE_URL}/api/instruments`);
  if (!response.ok) throw new Error(`GET /api/instruments answered ${response.status}.`);
  const body = (await response.json()) as { items: EvalLink[] };
  return body.items.map(({ name, slug }) => ({ name, slug }));
}

async function ask(question: ScoredQuestion): Promise<EvalReply> {
  const response = await fetch(`${TEST_BASE_URL}/api/assistant/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: question.question }),
    signal: AbortSignal.timeout(ASK_TIMEOUT_MS),
  });
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return readAskResponse(response.status, body);
}

async function main(): Promise<void> {
  const env = readRealAiEnv(REPOSITORY_ENV_PATH, 'eval:assistant');
  if (!env.ok) return fail(env.message);

  // Another server already answering on :4100 would be asked instead of this one.
  if (await isTestServerHealthy()) {
    return fail('The test copy did not start. Is port 4100 already in use?');
  }

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      process.stderr.write('Stopped; no score is recorded.\n');
      void stopServer().then(() => process.exit(130));
    });
  }

  const started = startTestServer(testServerEnv(process.env, env.settings));
  child = started;
  started.on('exit', () => {
    childExited = true;
  });

  const ready = await waitForTestServer(READY_TIMEOUT_MS, () => childExited);
  if (ready !== 'healthy') {
    return fail(`The test copy did not answer ${TEST_BASE_URL}/api/health within 30 s.`);
  }

  await seedTestServer();
  const published = await publishedPages();
  const publishedSlugs = new Set(published.map((page) => page.slug));
  const questions = withExpectedSlugs(EVAL_QUESTIONS, published);

  print(`Model: ${env.settings.AI_MODEL ?? DEFAULT_MODEL}`);
  print(`Published pages before the run: ${publishedSlugs.size}`);
  print(`Asking ${questions.length} questions, 30 s apart (about 10 to 15 minutes).\n`);

  const outcomes = await askAll(questions, {
    ask,
    wait: sleep,
    print,
    onOutcome: (outcome) => print(formatOutcome(outcome, publishedSlugs)),
  });

  const scores = scoreEval(outcomes, publishedSlugs);
  print(formatScores(scores));
  await stopServer();
  process.exit(evalExitCode(scores));
}

main().catch(async (error: unknown) => {
  await fail(error instanceof Error ? error.message : String(error));
});

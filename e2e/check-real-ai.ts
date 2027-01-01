/**
 * The key check of `pnpm qa:serve:ai` and `pnpm eval:assistant` (S07.4 AC4, AC6), run before the
 * build and before `test:db:prepare`: `tsx e2e/check-real-ai.ts <command> [<.env path>]`. Exits 1
 * with the command's one-line refusal when `.env` or its `AI_API_KEY` is missing, and 0 silently
 * otherwise; it never prints a value from `.env`. The path defaults to the repository's `.env`
 * (tests pass a temporary file).
 */
import { isRealAiCommand, readRealAiEnv, REPOSITORY_ENV_PATH } from './helpers/real-ai-env';

const [command, envPath = REPOSITORY_ENV_PATH] = process.argv.slice(2);

if (!isRealAiCommand(command)) {
  process.stderr.write('Usage: tsx e2e/check-real-ai.ts qa:serve:ai|eval:assistant [.env path]\n');
  process.exit(2);
}

const result = readRealAiEnv(envPath, command);
if (!result.ok) {
  process.stderr.write(`${result.message}\n`);
  process.exit(1);
}

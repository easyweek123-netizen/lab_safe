import { statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Email, SignUpRequest } from '@labsafe/shared';
import { z } from 'zod';

/**
 * `WEB_DIST_DIR`, resolved against the working directory to an absolute path. It must contain
 * `index.html`, so a wrong folder stops the start-up instead of serving 404s (S01.3 AC3).
 */
const WebDistDir = z.string().transform((dir, ctx) => {
  const absolute = resolve(dir);
  if (statSync(join(absolute, 'index.html'), { throwIfNoEntry: false })?.isFile()) {
    return absolute;
  }
  ctx.issues.push({ code: 'custom', input: dir, message: `no index.html in ${absolute}` });
  return z.NEVER;
});

/** The first admin's settings: all three or none (S02.2 AC1, AC2, E02 design "Flows"). */
const BOOTSTRAP_ADMIN_SETTINGS = [
  'BOOTSTRAP_ADMIN_EMAIL',
  'BOOTSTRAP_ADMIN_PASSWORD',
  'BOOTSTRAP_ADMIN_NAME',
] as const;

/** The real model's defaults (S07.4 AC1): `gpt-oss-120b` on Groq. */
const DEFAULT_AI_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_AI_MODEL = 'openai/gpt-oss-120b';

/** A setting with more than spaces in it. The refinements also run on unparsed values. */
function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

/** The account `BootstrapAdminService` creates when no admin exists. */
export interface BootstrapAdmin {
  email: string;
  password: string;
  name: string;
}

// Start-up settings (E01 design §7, design doc §10). Later epics add their settings here.
const ConfigSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'], {
        error: 'must be one of development, test, production',
      })
      .default('development'),
    PORT: z.coerce
      .number({ error: 'must be a whole number from 1 to 65535' })
      .int({ error: 'must be a whole number from 1 to 65535' })
      .min(1, { error: 'must be a whole number from 1 to 65535' })
      .max(65535, { error: 'must be a whole number from 1 to 65535' })
      .default(3000),
    DATABASE_URL: z.url({
      error: (issue) => (issue.input === undefined ? 'is required' : 'must be a valid URL'),
    }),
    // When set, Nest serves the built web app from this folder (S01.3, design §7).
    WEB_DIST_DIR: WebDistDir.optional(),
    // `Secure` on the session cookie (E02 design "Endpoints"). Unset: true only in production.
    COOKIE_SECURE: z
      .enum(['true', 'false'], { error: 'must be true or false' })
      .transform((value) => value === 'true')
      .optional(),
    // Checked with the sign-up rules, so the first admin could also have signed up (S02.2 AC2).
    BOOTSTRAP_ADMIN_EMAIL: Email.optional(),
    BOOTSTRAP_ADMIN_PASSWORD: SignUpRequest.shape.password.optional(),
    BOOTSTRAP_ADMIN_NAME: SignUpRequest.shape.name.optional(),
    // The assistant's model (E07 design "API layer"): the stand-in `fake` or the real model
    // behind an OpenAI-compatible API (S07.4). Production refuses `fake`.
    AI_PROVIDER: z
      .enum(['fake', 'openai-compatible'], { error: 'must be fake or openai-compatible' })
      .default('fake'),
    // The OpenAI-compatible server, without `/chat/completions` (S07.4 AC1).
    AI_BASE_URL: z
      .url({ protocol: /^https?$/, error: 'must be an http or https URL' })
      .default(DEFAULT_AI_BASE_URL),
    // Required for `openai-compatible`; empty counts as unset. Never in a message or a log.
    AI_API_KEY: z
      .string()
      .optional()
      .transform((key) => (key === undefined || key.trim() === '' ? undefined : key)),
    AI_MODEL: z.string().trim().min(1, { error: 'must not be empty' }).default(DEFAULT_AI_MODEL),
    // Questions sent to the model per UTC hour, site-wide (S07.3, design doc I10).
    AI_HOURLY_LIMIT: z.coerce
      .number({ error: 'must be a whole number of at least 1' })
      .int({ error: 'must be a whole number of at least 1' })
      .min(1, { error: 'must be a whole number of at least 1' })
      .default(100),
    // The deadline of one question, every model call included (S07.3, E07-D5).
    AI_TIMEOUT_MS: z.coerce
      .number({ error: 'must be a whole number from 100 to 60000' })
      .int({ error: 'must be a whole number from 100 to 60000' })
      .min(100, { error: 'must be a whole number from 100 to 60000' })
      .max(60_000, { error: 'must be a whole number from 100 to 60000' })
      .default(15_000),
  })
  .superRefine(
    (config, ctx) => {
      const missing = BOOTSTRAP_ADMIN_SETTINGS.filter((name) => config[name] === undefined);
      if (missing.length === 0 || missing.length === BOOTSTRAP_ADMIN_SETTINGS.length) return;
      for (const name of missing) {
        ctx.addIssue({
          code: 'custom',
          path: [name],
          message: 'is required when any BOOTSTRAP_ADMIN_* setting is set',
        });
      }
    },
    // Also runs when another setting is bad, so one line names every problem.
    { when: () => true },
  )
  .superRefine(
    (config, ctx) => {
      if (config.AI_PROVIDER === 'openai-compatible' && !hasText(config.AI_API_KEY)) {
        ctx.addIssue({
          code: 'custom',
          path: ['AI_API_KEY'],
          message: 'is required when AI_PROVIDER is openai-compatible',
        });
      }
      if (config.NODE_ENV === 'production' && config.AI_PROVIDER === 'fake') {
        ctx.addIssue({
          code: 'custom',
          path: ['AI_PROVIDER'],
          message: 'must be openai-compatible when NODE_ENV is production',
        });
      }
    },
    { when: () => true },
  )
  .transform(
    ({ BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD, BOOTSTRAP_ADMIN_NAME, ...config }) => ({
      ...config,
      COOKIE_SECURE: config.COOKIE_SECURE ?? config.NODE_ENV === 'production',
      BOOTSTRAP_ADMIN:
        BOOTSTRAP_ADMIN_EMAIL !== undefined &&
        BOOTSTRAP_ADMIN_PASSWORD !== undefined &&
        BOOTSTRAP_ADMIN_NAME !== undefined
          ? ({
              email: BOOTSTRAP_ADMIN_EMAIL,
              password: BOOTSTRAP_ADMIN_PASSWORD,
              name: BOOTSTRAP_ADMIN_NAME,
            } satisfies BootstrapAdmin)
          : undefined,
    }),
  );

export type AppConfig = z.output<typeof ConfigSchema>;

export class ConfigError extends Error {
  override name = 'ConfigError';
}

/** Injection token for the validated `AppConfig`. */
export const APP_CONFIG = Symbol('APP_CONFIG');

/**
 * Validates the settings. Throws one `ConfigError` that names every bad setting, for example
 * `Invalid configuration: DATABASE_URL: is required; PORT: must be a whole number from 1 to 65535`.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = ConfigSchema.safeParse(env);
  if (result.success) return result.data;

  const problems = new Map<string, string>();
  for (const issue of result.error.issues) {
    const name = issue.path.map(String).join('.') || '(root)';
    if (!problems.has(name)) problems.set(name, issue.message);
  }
  const parts = [...problems].map(([name, message]) => `${name}: ${message}`);
  throw new ConfigError(`Invalid configuration: ${parts.join('; ')}`);
}

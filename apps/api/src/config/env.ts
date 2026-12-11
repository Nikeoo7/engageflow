import { z } from 'zod';

// An origin is scheme + host + port with no path, e.g. https://app.example.com
const originSchema = z
  .url()
  .refine(
    (value) => new URL(value).origin === value,
    'must be an origin such as https://app.example.com (no path or trailing slash)',
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url(),
  // HS256 needs a long random key; 32+ characters stops weak placeholder values.
  JWT_ACCESS_SECRET: z.string().min(32),
  // Comma-separated list of dashboard origins allowed to call the API from a browser.
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(z.array(originSchema).min(1)),
  // Number of reverse proxies in front of the API: 0 locally, 1 on Render.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Reads and validates configuration once, at startup. A bad value stops the
 * server immediately with a clear message instead of failing later at runtime.
 */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${problems}`);
  }
  return result.data;
}

import { defineConfig } from 'vitest/config';

// Local runs read the shared .env at the repository root. CI provides real
// environment variables instead, so a missing file is fine.
try {
  process.loadEnvFile('../../.env');
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
}

export default defineConfig({
  test: {
    // Applies migrations to the test database once before any test runs.
    globalSetup: ['./src/test/global-setup.ts'],
    // Database tests share one database, so test files run one after another.
    fileParallelism: false,
  },
});

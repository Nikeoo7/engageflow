import { execFileSync } from 'node:child_process';
import { getTestDatabaseUrl } from './test-database.js';

/** Runs once before the whole test run: brings the test database up to date. */
export default function setup(): void {
  const url = getTestDatabaseUrl();
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    // Prisma reads DATABASE_URL, so point it at the test database for this command only.
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  });
}

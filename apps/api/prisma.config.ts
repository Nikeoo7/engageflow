import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Prisma does not read .env by itself, and ours lives at the repository root.
// Run Prisma through the package scripts (pnpm --filter @engageflow/api db:...),
// which start in apps/api so this relative path is correct.
config({ path: '../../.env' });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});

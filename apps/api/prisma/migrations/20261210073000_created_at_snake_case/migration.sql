-- Rename createdAt to created_at so every column follows the snake_case convention.
-- RENAME COLUMN keeps existing data; letting Prisma generate this would drop and re-add the columns.
ALTER TABLE "workspaces" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "users" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "memberships" RENAME COLUMN "createdAt" TO "created_at";

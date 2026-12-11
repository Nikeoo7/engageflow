-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('PAGE_VIEW', 'CLICK');

-- AlterTable: add the public key without breaking workspaces that already exist.
-- Existing rows get a random key from md5 (only development data exists at this point);
-- new workspaces get theirs from the application (16 random bytes, hex).
ALTER TABLE "workspaces" ADD COLUMN "public_key" TEXT;
UPDATE "workspaces" SET "public_key" = 'ef_' || md5(random()::text || clock_timestamp()::text || "id"::text);
ALTER TABLE "workspaces" ALTER COLUMN "public_key" SET NOT NULL;

-- CreateTable
CREATE TABLE "visitors" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "anonymous_id" UUID NOT NULL,
    "first_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visitor_sessions" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "visitor_id" UUID NOT NULL,
    "client_session_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),
    "current_path" TEXT,
    "current_path_since" TIMESTAMPTZ(3),
    "is_idle" BOOLEAN NOT NULL DEFAULT false,
    "user_agent" TEXT,
    "referrer" TEXT,

    CONSTRAINT "visitor_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "client_event_id" UUID NOT NULL,
    "type" "EventType" NOT NULL,
    "path" TEXT NOT NULL,
    "data" JSONB,
    "sent_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_public_key_key" ON "workspaces"("public_key");

-- CreateIndex
CREATE UNIQUE INDEX "visitors_workspace_id_anonymous_id_key" ON "visitors"("workspace_id", "anonymous_id");

-- CreateIndex
CREATE INDEX "visitor_sessions_workspace_id_last_seen_at_idx" ON "visitor_sessions"("workspace_id", "last_seen_at");

-- CreateIndex
CREATE INDEX "visitor_sessions_visitor_id_idx" ON "visitor_sessions"("visitor_id");

-- CreateIndex
CREATE UNIQUE INDEX "visitor_sessions_workspace_id_client_session_id_key" ON "visitor_sessions"("workspace_id", "client_session_id");

-- CreateIndex
CREATE INDEX "events_session_id_created_at_idx" ON "events"("session_id", "created_at");

-- CreateIndex
CREATE INDEX "events_workspace_id_created_at_idx" ON "events"("workspace_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "events_workspace_id_client_event_id_key" ON "events"("workspace_id", "client_event_id");

-- AddForeignKey
ALTER TABLE "visitors" ADD CONSTRAINT "visitors_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_sessions" ADD CONSTRAINT "visitor_sessions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_sessions" ADD CONSTRAINT "visitor_sessions_visitor_id_fkey" FOREIGN KEY ("visitor_id") REFERENCES "visitors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "visitor_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

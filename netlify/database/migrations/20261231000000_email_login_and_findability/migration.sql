-- In prisma/schema.prisma already, but no migration created them. IF NOT EXISTS
-- keeps this safe on a database that was brought up to date by hand.

ALTER TABLE "FlaggedMove" ADD COLUMN IF NOT EXISTS "findability" JSONB;

CREATE TABLE IF NOT EXISTS "EmailLoginToken" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailLoginToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "EmailLoginToken_tokenHash_key" ON "EmailLoginToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "EmailLoginToken_email_idx" ON "EmailLoginToken"("email");

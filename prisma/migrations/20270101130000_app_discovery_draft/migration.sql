-- f-introduction t-208: reflections someone has not finished.
--
-- One row per person and discovery question, replaced in place as they write,
-- and removed when the answer is saved. It is not an answer, and the AI never
-- reads it. The model's docblock in `prisma/schema/app.prisma` gives the
-- reasoning.
--
-- ERASURE (GDPR Art. 17). `userId` has no Prisma `@relation`, because a fork
-- table must not add a reverse field to Sunrise's `User`. Its foreign key is
-- HAND-WRITTEN below, against the mapped table `user`, `ON DELETE CASCADE`:
-- these are the person's own words and go with the account.
-- `lib/app/leaf-db-drift.ts` pins it.
--
-- TENANCY. The table carries `orgId`, the CHECK that it is set, and a dormant
-- `org_isolation` policy (`.context/app/database-changes.md`). On a database
-- where `npm run db:tenancy:enable` has already run, run it again.
--
-- WHAT WAS STRIPPED FROM THE GENERATED SQL. Every statement not naming
-- app_discovery_draft: each was a DROP of a foreign key, index or default that
-- Prisma cannot model, and none is ours to remove.

-- CreateTable
CREATE TABLE "app_discovery_draft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "words" TEXT NOT NULL,
    "branch" TEXT,
    "savedAs" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "orgId" TEXT,

    CONSTRAINT "app_discovery_draft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "app_discovery_draft_orgId_idx" ON "app_discovery_draft"("orgId");

-- CreateIndex
CREATE INDEX "app_discovery_draft_userId_idx" ON "app_discovery_draft"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "app_discovery_draft_orgId_userId_questionId_key" ON "app_discovery_draft"("orgId", "userId", "questionId");

-- AddForeignKey
ALTER TABLE "app_discovery_draft" ADD CONSTRAINT "app_discovery_draft_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey (HAND-WRITTEN, see the header. Mapped table `user`, not `User`.)
ALTER TABLE "app_discovery_draft" ADD CONSTRAINT "app_discovery_draft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- t-115: every app_* row names its org.
ALTER TABLE "app_discovery_draft" ADD CONSTRAINT "app_discovery_draft_orgId_not_null" CHECK ("orgId" IS NOT NULL);

-- t-112: dormant until `npm run db:tenancy:enable`.
CREATE POLICY "org_isolation" ON "app_discovery_draft"
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR "orgId" = NULLIF(current_setting('app.current_org', true), '')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR "orgId" = NULLIF(current_setting('app.current_org', true), '')
  );

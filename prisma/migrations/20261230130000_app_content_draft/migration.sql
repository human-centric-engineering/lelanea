-- f-page-editor t-200: words being worked on and not yet published.
--
-- One draft per page (and, from t-201, per long piece), shared by every admin.
-- The model's docblock in `prisma/schema/app.prisma` gives the reasoning.
--
-- ERASURE (GDPR Art. 17). `editorId` has no Prisma `@relation`, because a fork
-- table must not add a reverse field to Sunrise's `User`. Its foreign key is
-- HAND-WRITTEN below, against the mapped table `user`, `ON DELETE SET NULL`:
-- erasing an admin keeps the words, not who was writing them.
-- `lib/app/leaf-db-drift.ts` pins it.
--
-- TENANCY. The table carries `orgId`, the CHECK that it is set, and a dormant
-- `org_isolation` policy (`.context/app/database-changes.md`).

-- CreateTable
CREATE TABLE "app_content_draft" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "itemSlug" TEXT NOT NULL,
    "body" JSONB NOT NULL,
    "baseRevision" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "editorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "orgId" TEXT,

    CONSTRAINT "app_content_draft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "app_content_draft_orgId_idx" ON "app_content_draft"("orgId");

-- CreateIndex
CREATE INDEX "app_content_draft_editorId_idx" ON "app_content_draft"("editorId");

-- CreateIndex
CREATE UNIQUE INDEX "app_content_draft_orgId_kind_itemSlug_key" ON "app_content_draft"("orgId", "kind", "itemSlug");

-- AddForeignKey
ALTER TABLE "app_content_draft" ADD CONSTRAINT "app_content_draft_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey (HAND-WRITTEN, see the header. Mapped table `user`, not `User`.)
ALTER TABLE "app_content_draft" ADD CONSTRAINT "app_content_draft_editorId_fkey" FOREIGN KEY ("editorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "app_content_draft" ADD CONSTRAINT "app_content_draft_kind_known" CHECK ("kind" IN ('page', 'document'));

-- t-115: every app_* row names its org.
ALTER TABLE "app_content_draft" ADD CONSTRAINT "app_content_draft_orgId_not_null" CHECK ("orgId" IS NOT NULL);

-- t-112: dormant until `npm run db:tenancy:enable`.
CREATE POLICY "org_isolation" ON "app_content_draft"
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR "orgId" = NULLIF(current_setting('app.current_org', true), '')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR "orgId" = NULLIF(current_setting('app.current_org', true), '')
  );

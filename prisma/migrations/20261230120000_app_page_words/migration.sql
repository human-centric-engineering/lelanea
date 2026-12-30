-- f-page-editor t-199: each page and email owns its words.
--
-- `app_page` holds one row per page, its words as a JSON object of field key to
-- text; `app_page_revision` holds one full snapshot per published version. The
-- models' docblocks in `prisma/schema/app.prisma` give the reasoning. Empty after
-- this migration; `20261230120100_app_page_words_data` fills them.
--
-- ERASURE (GDPR Art. 17). `app_page_revision.editorId` has no Prisma
-- `@relation`, because a fork table must not add a reverse field to Sunrise's
-- `User`. Its foreign key is HAND-WRITTEN below, against the mapped table
-- `user`, `ON DELETE SET NULL`: erasing an admin removes who made an edit, not
-- the record that the words changed. `lib/app/leaf-db-drift.ts` pins it.
--
-- TENANCY. Both tables carry `orgId`, the CHECK that it is set, and a dormant
-- `org_isolation` policy (`.context/app/database-changes.md`).
--
-- Generated with `prisma migrate diff`, then stripped of the drops it emits for
-- objects Prisma cannot model. Apply with `npm run db:migrate:deploy`.

-- CreateTable
CREATE TABLE "app_page" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "words" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "orgId" TEXT,

    CONSTRAINT "app_page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_page_revision" (
    "id" TEXT NOT NULL,
    "pageSlug" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "words" JSONB NOT NULL,
    "changedFields" TEXT[],
    "origin" "app_content_revision_origin" NOT NULL,
    "note" TEXT,
    "editorId" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "orgId" TEXT,

    CONSTRAINT "app_page_revision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "app_page_orgId_idx" ON "app_page"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "app_page_orgId_slug_key" ON "app_page"("orgId", "slug");

-- CreateIndex
CREATE INDEX "app_page_revision_orgId_idx" ON "app_page_revision"("orgId");

-- CreateIndex
CREATE INDEX "app_page_revision_editorId_idx" ON "app_page_revision"("editorId");

-- CreateIndex
CREATE UNIQUE INDEX "app_page_revision_pageId_revision_key" ON "app_page_revision"("pageId", "revision");

-- AddForeignKey
ALTER TABLE "app_page" ADD CONSTRAINT "app_page_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_page_revision" ADD CONSTRAINT "app_page_revision_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "app_page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_page_revision" ADD CONSTRAINT "app_page_revision_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey (HAND-WRITTEN, see the header. Mapped table `user`, not `User`.)
ALTER TABLE "app_page_revision" ADD CONSTRAINT "app_page_revision_editorId_fkey" FOREIGN KEY ("editorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- t-115: every app_* row names its org.
ALTER TABLE "app_page" ADD CONSTRAINT "app_page_orgId_not_null" CHECK ("orgId" IS NOT NULL);
ALTER TABLE "app_page_revision" ADD CONSTRAINT "app_page_revision_orgId_not_null" CHECK ("orgId" IS NOT NULL);

-- t-112: dormant until `npm run db:tenancy:enable`.
CREATE POLICY "org_isolation" ON "app_page"
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR "orgId" = NULLIF(current_setting('app.current_org', true), '')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR "orgId" = NULLIF(current_setting('app.current_org', true), '')
  );

CREATE POLICY "org_isolation" ON "app_page_revision"
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR "orgId" = NULLIF(current_setting('app.current_org', true), '')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR "orgId" = NULLIF(current_setting('app.current_org', true), '')
  );

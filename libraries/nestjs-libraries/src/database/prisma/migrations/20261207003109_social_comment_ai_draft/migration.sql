-- AlterTable
ALTER TABLE "SocialComment" ADD COLUMN     "aiDraft" TEXT,
ADD COLUMN     "aiDraftStatus" TEXT,
ADD COLUMN     "aiDraftUpdatedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "SocialComment_organizationId_aiDraftStatus_idx" ON "SocialComment"("organizationId", "aiDraftStatus");

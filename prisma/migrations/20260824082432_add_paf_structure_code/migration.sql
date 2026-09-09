-- CreateEnum
CREATE TYPE "PafDimension" AS ENUM ('PROBLEM', 'AREA', 'FAILURE');

-- AlterTable
ALTER TABLE "CostEntry" ADD COLUMN     "pafAreaId" TEXT,
ADD COLUMN     "pafFailureId" TEXT,
ADD COLUMN     "pafProblemId" TEXT;

-- CreateTable
CREATE TABLE "PafStructureCode" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "dimension" "PafDimension" NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PafStructureCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PafStructureCode_orgId_code_key" ON "PafStructureCode"("orgId", "code");

-- CreateIndex
CREATE INDEX "CostEntry_orgId_pafProblemId_pafAreaId_pafFailureId_idx" ON "CostEntry"("orgId", "pafProblemId", "pafAreaId", "pafFailureId");

-- AddForeignKey
ALTER TABLE "CostEntry" ADD CONSTRAINT "CostEntry_pafProblemId_fkey" FOREIGN KEY ("pafProblemId") REFERENCES "PafStructureCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostEntry" ADD CONSTRAINT "CostEntry_pafAreaId_fkey" FOREIGN KEY ("pafAreaId") REFERENCES "PafStructureCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostEntry" ADD CONSTRAINT "CostEntry_pafFailureId_fkey" FOREIGN KEY ("pafFailureId") REFERENCES "PafStructureCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

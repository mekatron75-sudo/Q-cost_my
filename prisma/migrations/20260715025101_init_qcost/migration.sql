-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MANAGER', 'EDITOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "QcostCategory" AS ENUM ('A', 'P', 'IF', 'EF');

-- CreateEnum
CREATE TYPE "Cycle" AS ENUM ('MONTHLY', 'HALF', 'CASE');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plant" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Plant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortNo" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "deptId" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'EDITOR',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QcostCode" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "category" "QcostCategory" NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "definition" TEXT,
    "formula" TEXT,
    "cycle" "Cycle" NOT NULL DEFAULT 'MONTHLY',
    "ownerDept" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "QcostCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostEntry" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "deptId" TEXT NOT NULL,
    "codeId" TEXT NOT NULL,
    "occurredOn" TIMESTAMP(3) NOT NULL,
    "yearMonth" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "hours" DECIMAL(10,3),
    "headcount" DECIMAL(10,2),
    "rate" DECIMAL(10,3),
    "materialCost" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "outsourceCost" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "travelCost" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "feeCost" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "disposalCost" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "etcCost" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "writerName" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CostEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlySales" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "amount" DECIMAL(16,3) NOT NULL DEFAULT 0,

    CONSTRAINT "MonthlySales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnnualTarget" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "targetSales" DECIMAL(16,3) NOT NULL,
    "ratioA" DECIMAL(6,4) NOT NULL,
    "ratioP" DECIMAL(6,4) NOT NULL,
    "ratioIF" DECIMAL(6,4) NOT NULL,
    "ratioEF" DECIMAL(6,4) NOT NULL,

    CONSTRAINT "AnnualTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateItem" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "value" DECIMAL(16,4),
    "unit" TEXT,
    "note" TEXT,
    "isConfidential" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "RateItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthClose" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "yearMonth" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedBy" TEXT NOT NULL,

    CONSTRAINT "MonthClose_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "table" TEXT NOT NULL,
    "targetId" TEXT,
    "diff" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Plant_orgId_name_key" ON "Plant"("orgId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Department_orgId_name_key" ON "Department"("orgId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "QcostCode_orgId_code_key" ON "QcostCode"("orgId", "code");

-- CreateIndex
CREATE INDEX "CostEntry_orgId_plantId_yearMonth_idx" ON "CostEntry"("orgId", "plantId", "yearMonth");

-- CreateIndex
CREATE INDEX "CostEntry_orgId_deptId_yearMonth_idx" ON "CostEntry"("orgId", "deptId", "yearMonth");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlySales_plantId_year_month_key" ON "MonthlySales"("plantId", "year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "AnnualTarget_plantId_year_key" ON "AnnualTarget"("plantId", "year");

-- CreateIndex
CREATE UNIQUE INDEX "RateItem_plantId_code_key" ON "RateItem"("plantId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "MonthClose_plantId_yearMonth_key" ON "MonthClose"("plantId", "yearMonth");

-- CreateIndex
CREATE INDEX "AuditLog_orgId_createdAt_idx" ON "AuditLog"("orgId", "createdAt");

-- AddForeignKey
ALTER TABLE "Plant" ADD CONSTRAINT "Plant_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_deptId_fkey" FOREIGN KEY ("deptId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostEntry" ADD CONSTRAINT "CostEntry_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostEntry" ADD CONSTRAINT "CostEntry_deptId_fkey" FOREIGN KEY ("deptId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostEntry" ADD CONSTRAINT "CostEntry_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "QcostCode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlySales" ADD CONSTRAINT "MonthlySales_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnualTarget" ADD CONSTRAINT "AnnualTarget_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RateItem" ADD CONSTRAINT "RateItem_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthClose" ADD CONSTRAINT "MonthClose_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

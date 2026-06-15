-- CreateEnum
CREATE TYPE "CashFlowType" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "CashFlowCategory" AS ENUM ('SALES_CASH', 'SALES_TRANSFER', 'SALES_QRIS', 'VOID_REVERSAL', 'OPERATIONAL', 'MANUAL');

-- CreateTable
CREATE TABLE "cash_flows" (
    "id" TEXT NOT NULL,
    "type" "CashFlowType" NOT NULL,
    "category" "CashFlowCategory" NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "reference_id" TEXT,
    "reference_type" TEXT,
    "notes" TEXT,
    "flow_date" DATE NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_flows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cash_flows_flow_date_idx" ON "cash_flows"("flow_date");

-- AddForeignKey
ALTER TABLE "cash_flows" ADD CONSTRAINT "cash_flows_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

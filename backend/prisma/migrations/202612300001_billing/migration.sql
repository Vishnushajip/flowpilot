-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('CREATED', 'PENDING', 'FAILED', 'PAID', 'REFUNDING', 'REFUNDED', 'VOID');

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "Status" NOT NULL DEFAULT 'CREATED',
    "orderId" TEXT,
    "paymentId" TEXT,
    "refundId" TEXT,
    "activeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "owner" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "payment" TEXT,
    "until" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "synced" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("owner")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "received" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_orderId_key" ON "Payment"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_paymentId_key" ON "Payment"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_refundId_key" ON "Payment"("refundId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_activeKey_key" ON "Payment"("activeKey");

-- CreateIndex
CREATE INDEX "Payment_owner_createdAt_idx" ON "Payment"("owner", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_status_checkedAt_idx" ON "Payment"("status", "checkedAt");

-- CreateIndex
CREATE INDEX "Subscription_synced_idx" ON "Subscription"("synced");

-- CreateIndex
CREATE INDEX "Subscription_until_idx" ON "Subscription"("until");

-- CreateIndex
CREATE INDEX "Event_reference_idx" ON "Event"("reference");

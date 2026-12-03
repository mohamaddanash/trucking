-- CreateTable
CREATE TABLE "trips" (
    "id" SERIAL NOT NULL,
    "client_id" INTEGER NOT NULL,
    "agent_id" INTEGER,
    "receiver_id" INTEGER,
    "truck_id" INTEGER,
    "trailer_id" INTEGER,
    "driver_id" INTEGER,
    "loading_place" TEXT NOT NULL,
    "discharge_place" TEXT NOT NULL,
    "cargo" TEXT NOT NULL,
    "expected_start_date" TIMESTAMP(3) NOT NULL,
    "actual_start_date" TIMESTAMP(3),
    "expected_delivery_date" TIMESTAMP(3) NOT NULL,
    "actual_delivery_date" TIMESTAMP(3),
    "agreed_price" DECIMAL(65,30) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'planned',
    "start_odometer" INTEGER,
    "end_odometer" INTEGER,
    "cancel_reason" TEXT,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_status_change" (
    "id" SERIAL NOT NULL,
    "tripId" INTEGER NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "changedBy" INTEGER NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trip_status_change_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" SERIAL NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "expenseDate" TIMESTAMP(3) NOT NULL,
    "tripId" INTEGER,
    "truckId" INTEGER,
    "maintenanceEntryId" INTEGER,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" SERIAL NOT NULL,
    "number" TEXT NOT NULL,
    "clientId" INTEGER NOT NULL,
    "issueDate" TIMESTAMP(3) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "total" DECIMAL(65,30) NOT NULL,
    "voidedAt" TIMESTAMP(3),
    "voidedBy" INTEGER,
    "voidReason" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice_Line" (
    "id" SERIAL NOT NULL,
    "invoiceId" INTEGER NOT NULL,
    "tripId" INTEGER,
    "serviceId" INTEGER,
    "amount" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "Invoice_Line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" SERIAL NOT NULL,
    "invoiceId" INTEGER NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "method" TEXT NOT NULL,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trips_client_id_expected_start_date_key" ON "trips"("client_id", "expected_start_date");

-- CreateIndex
CREATE UNIQUE INDEX "trips_truck_id_expected_delivery_date_expected_start_date_key" ON "trips"("truck_id", "expected_delivery_date", "expected_start_date");

-- CreateIndex
CREATE UNIQUE INDEX "trips_trailer_id_expected_start_date_expected_delivery_date_key" ON "trips"("trailer_id", "expected_start_date", "expected_delivery_date");

-- CreateIndex
CREATE UNIQUE INDEX "trips_driver_id_expected_delivery_date_expected_start_date_key" ON "trips"("driver_id", "expected_delivery_date", "expected_start_date");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- CreateIndex
CREATE INDEX "Invoice_Line_tripId_idx" ON "Invoice_Line"("tripId");

-- CreateIndex
CREATE INDEX "Invoice_Line_serviceId_idx" ON "Invoice_Line"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_Line_invoiceId_tripId_key" ON "Invoice_Line"("invoiceId", "tripId");

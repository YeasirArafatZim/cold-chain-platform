-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TemperatureZone" AS ENUM ('FROZEN', 'CHILLED');

-- CreateEnum
CREATE TYPE "TruckStatus" AS ENUM ('ACTIVE', 'COOLING_FAILED', 'DELAYED', 'OFFLINE');

-- CreateEnum
CREATE TYPE "CargoType" AS ENUM ('PHARMA', 'SEAFOOD', 'PERISHABLE');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('BOOKED', 'DISRUPTED', 'IN_RESCUE', 'DELIVERED', 'RELEASED');

-- CreateEnum
CREATE TYPE "AllocationRole" AS ENUM ('ORIGINAL', 'RESCUE');

-- CreateEnum
CREATE TYPE "IdempotencyStatus" AS ENUM ('PROCESSING', 'COMPLETED');

-- CreateEnum
CREATE TYPE "DisruptionKind" AS ENUM ('COOLING_FAILURE', 'TRAFFIC_DELAY');

-- CreateEnum
CREATE TYPE "DisruptionStatus" AS ENUM ('OPEN', 'PLANS_READY', 'UNRESCUABLE', 'RESOLVED');

-- CreateEnum
CREATE TYPE "RescuePlanStatus" AS ENUM ('PROPOSED', 'APPROVED', 'REJECTED', 'SUPERSEDED', 'EXPIRED');

-- CreateTable
CREATE TABLE "hub" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hub_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "truck" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "status" "TruckStatus" NOT NULL DEFAULT 'ACTIVE',
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "eta_minutes" INTEGER NOT NULL,
    "reliability" DOUBLE PRECISION NOT NULL DEFAULT 0.85,
    "origin_hub_id" INTEGER NOT NULL,
    "destination_hub_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "truck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zone_capacity" (
    "truck_id" INTEGER NOT NULL,
    "zone" "TemperatureZone" NOT NULL,
    "total_slots" INTEGER NOT NULL,
    "reserved_slots" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "zone_capacity_pkey" PRIMARY KEY ("truck_id","zone")
);

-- CreateTable
CREATE TABLE "shipment" (
    "id" SERIAL NOT NULL,
    "external_id" TEXT NOT NULL,
    "zone" "TemperatureZone" NOT NULL,
    "pallet_count" INTEGER NOT NULL,
    "cargo_type" "CargoType" NOT NULL,
    "spoilage_deadline" TIMESTAMP(3) NOT NULL,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'BOOKED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "allocation" (
    "id" SERIAL NOT NULL,
    "shipment_id" INTEGER NOT NULL,
    "truck_id" INTEGER NOT NULL,
    "zone" "TemperatureZone" NOT NULL,
    "pallet_count" INTEGER NOT NULL,
    "role" "AllocationRole" NOT NULL DEFAULT 'ORIGINAL',
    "released_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "allocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_record" (
    "key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status" "IdempotencyStatus" NOT NULL DEFAULT 'PROCESSING',
    "http_status" INTEGER,
    "response_body" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "idempotency_record_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "disruption" (
    "id" SERIAL NOT NULL,
    "truck_id" INTEGER NOT NULL,
    "kind" "DisruptionKind" NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "status" "DisruptionStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "disruption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_plan" (
    "id" SERIAL NOT NULL,
    "disruption_id" INTEGER NOT NULL,
    "shipment_id" INTEGER NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "rationale" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "RescuePlanStatus" NOT NULL DEFAULT 'PROPOSED',
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rescue_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_leg" (
    "id" SERIAL NOT NULL,
    "rescue_plan_id" INTEGER NOT NULL,
    "from_truck_id" INTEGER NOT NULL,
    "to_truck_id" INTEGER NOT NULL,
    "zone" "TemperatureZone" NOT NULL,
    "pallet_count" INTEGER NOT NULL,
    "eta_minutes" INTEGER NOT NULL,
    CONSTRAINT "rescue_leg_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_event" (
    "id" SERIAL NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_event_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "hub_code_key" ON "hub"("code");
CREATE UNIQUE INDEX "truck_code_key" ON "truck"("code");
CREATE UNIQUE INDEX "shipment_external_id_key" ON "shipment"("external_id");
CREATE UNIQUE INDEX "disruption_idempotency_key_key" ON "disruption"("idempotency_key");

ALTER TABLE "truck" ADD CONSTRAINT "truck_origin_hub_id_fkey" FOREIGN KEY ("origin_hub_id") REFERENCES "hub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "truck" ADD CONSTRAINT "truck_destination_hub_id_fkey" FOREIGN KEY ("destination_hub_id") REFERENCES "hub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "zone_capacity" ADD CONSTRAINT "zone_capacity_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "truck"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "truck"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "disruption" ADD CONSTRAINT "disruption_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "truck"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "rescue_plan" ADD CONSTRAINT "rescue_plan_disruption_id_fkey" FOREIGN KEY ("disruption_id") REFERENCES "disruption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "rescue_plan" ADD CONSTRAINT "rescue_plan_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "rescue_leg" ADD CONSTRAINT "rescue_leg_rescue_plan_id_fkey" FOREIGN KEY ("rescue_plan_id") REFERENCES "rescue_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rescue_leg" ADD CONSTRAINT "rescue_leg_from_truck_id_fkey" FOREIGN KEY ("from_truck_id") REFERENCES "truck"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "rescue_leg" ADD CONSTRAINT "rescue_leg_to_truck_id_fkey" FOREIGN KEY ("to_truck_id") REFERENCES "truck"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
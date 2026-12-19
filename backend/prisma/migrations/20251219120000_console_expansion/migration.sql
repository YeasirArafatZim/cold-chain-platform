-- Truck registration and location
ALTER TABLE "truck" ADD COLUMN IF NOT EXISTS "registration_number" TEXT;
ALTER TABLE "truck" ADD COLUMN IF NOT EXISTS "location_label" TEXT;

UPDATE "truck" SET "registration_number" = 'REG-' || "code" WHERE "registration_number" IS NULL;
UPDATE "truck" SET "location_label" = 'En route' WHERE "location_label" IS NULL;

ALTER TABLE "truck" ALTER COLUMN "registration_number" SET NOT NULL;
ALTER TABLE "truck" ALTER COLUMN "location_label" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "truck_registration_number_key" ON "truck"("registration_number");

-- Shipment hubs (nullable first for backfill)
ALTER TABLE "shipment" ADD COLUMN IF NOT EXISTS "origin_hub_id" INTEGER;
ALTER TABLE "shipment" ADD COLUMN IF NOT EXISTS "destination_hub_id" INTEGER;

UPDATE "shipment" s
SET "origin_hub_id" = (SELECT "origin_hub_id" FROM "truck" t INNER JOIN "allocation" a ON a."truck_id" = t."id" WHERE a."shipment_id" = s."id" LIMIT 1),
    "destination_hub_id" = (SELECT "destination_hub_id" FROM "truck" t INNER JOIN "allocation" a ON a."truck_id" = t."id" WHERE a."shipment_id" = s."id" LIMIT 1)
WHERE "origin_hub_id" IS NULL;

UPDATE "shipment" SET "origin_hub_id" = 1, "destination_hub_id" = 2 WHERE "origin_hub_id" IS NULL;

ALTER TABLE "shipment" ALTER COLUMN "origin_hub_id" SET NOT NULL;
ALTER TABLE "shipment" ALTER COLUMN "destination_hub_id" SET NOT NULL;

ALTER TABLE "shipment" ADD CONSTRAINT "shipment_origin_hub_id_fkey" FOREIGN KEY ("origin_hub_id") REFERENCES "hub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shipment" ADD CONSTRAINT "shipment_destination_hub_id_fkey" FOREIGN KEY ("destination_hub_id") REFERENCES "hub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- TruckStatus enum migration
CREATE TYPE "TruckStatus_new" AS ENUM ('AVAILABLE', 'IN_TRANSIT', 'DELAYED', 'MAINTENANCE', 'COOLING_FAILURE');

ALTER TABLE "truck" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "truck" ALTER COLUMN "status" TYPE "TruckStatus_new" USING (
  CASE "status"::text
    WHEN 'ACTIVE' THEN 'IN_TRANSIT'::"TruckStatus_new"
    WHEN 'COOLING_FAILED' THEN 'COOLING_FAILURE'::"TruckStatus_new"
    WHEN 'DELAYED' THEN 'DELAYED'::"TruckStatus_new"
    WHEN 'OFFLINE' THEN 'MAINTENANCE'::"TruckStatus_new"
    ELSE 'AVAILABLE'::"TruckStatus_new"
  END
);

DROP TYPE "TruckStatus";
ALTER TYPE "TruckStatus_new" RENAME TO "TruckStatus";
ALTER TABLE "truck" ALTER COLUMN "status" SET DEFAULT 'AVAILABLE'::"TruckStatus";

-- DisruptionKind enum migration
CREATE TYPE "DisruptionKind_new" AS ENUM (
  'COOLING_FAILURE',
  'TEMPERATURE_DEVIATION',
  'TRUCK_BREAKDOWN',
  'ROUTE_DISRUPTION',
  'DELAYED_DELIVERY'
);

ALTER TABLE "disruption" ALTER COLUMN "kind" TYPE "DisruptionKind_new" USING (
  CASE "kind"::text
    WHEN 'TRAFFIC_DELAY' THEN 'DELAYED_DELIVERY'::"DisruptionKind_new"
    ELSE "kind"::text::"DisruptionKind_new"
  END
);

DROP TYPE "DisruptionKind";
ALTER TYPE "DisruptionKind_new" RENAME TO "DisruptionKind";
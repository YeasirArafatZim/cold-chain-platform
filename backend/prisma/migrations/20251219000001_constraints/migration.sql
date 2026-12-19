ALTER TABLE "zone_capacity"
  ADD CONSTRAINT "zone_capacity_reserved_slots_check"
  CHECK (reserved_slots >= 0 AND reserved_slots <= total_slots);

CREATE UNIQUE INDEX "rescue_plan_one_approved_per_disruption"
  ON "rescue_plan" ("disruption_id")
  WHERE status = 'APPROVED';
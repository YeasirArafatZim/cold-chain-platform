export const zoneLabel: Record<string, string> = {
  FROZEN: "Frozen −20°C",
  CHILLED: "Chilled 2–8°C",
};

export const cargoLabel: Record<string, string> = {
  PHARMA: "Pharma",
  SEAFOOD: "Seafood",
  PERISHABLE: "Perishable Food",
};

export const truckStatusLabel: Record<string, string> = {
  AVAILABLE: "Available",
  IN_TRANSIT: "In Transit",
  DELAYED: "Delayed",
  MAINTENANCE: "Maintenance",
  COOLING_FAILURE: "Cooling Failure",
};

export const disruptionKindLabel: Record<string, string> = {
  COOLING_FAILURE: "Cooling failure",
  TEMPERATURE_DEVIATION: "Temperature deviation",
  TRUCK_BREAKDOWN: "Truck breakdown",
  ROUTE_DISRUPTION: "Route disruption",
  DELAYED_DELIVERY: "Delayed delivery",
};
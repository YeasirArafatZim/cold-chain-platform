import {
  AllocationRole,
  CargoType,
  PrismaClient,
  ShipmentStatus,
  TemperatureZone,
  TruckStatus,
} from '@prisma/client';

const prisma = new PrismaClient();

const hubs = [
  { code: 'DHK', name: 'Dhaka', lat: 23.8103, lng: 90.4125 },
  { code: 'CTG', name: 'Chattogram', lat: 22.3569, lng: 91.7832 },
  { code: 'KHL', name: 'Khulna', lat: 22.8456, lng: 89.5403 },
  { code: 'SYL', name: 'Sylhet', lat: 24.8949, lng: 91.8687 },
] as const;

type TruckSeed = {
  code: string;
  registration: string;
  location: string;
  origin: string;
  dest: string;
  lat: number;
  lng: number;
  eta: number;
  reliability: number;
  status: TruckStatus;
  zones: { zone: TemperatureZone; total: number; reserved: number }[];
};

const trucks: TruckSeed[] = [
  {
    code: 'TK-DHK-CTG-CH1',
    registration: 'DHK-METRO-KA-1024',
    location: 'Narshingdi Corridor',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.5,
    lng: 91.2,
    eta: 180,
    reliability: 0.92,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'CHILLED', total: 8, reserved: 6 }],
  },
  {
    code: 'TK-DHK-CTG-CH2',
    registration: 'DHK-METRO-KA-2048',
    location: 'Comilla Bypass',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.2,
    lng: 91.5,
    eta: 200,
    reliability: 0.88,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'CHILLED', total: 6, reserved: 5 }],
  },
  {
    code: 'TK-DHK-CTG-FZ1',
    registration: 'DHK-METRO-FZ-3301',
    location: 'Meghna Bridge',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.4,
    lng: 91.0,
    eta: 190,
    reliability: 0.9,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'FROZEN', total: 10, reserved: 2 }],
  },
  {
    code: 'TK-CTG-DHK-CH1',
    registration: 'CTG-PORT-CH-8890',
    location: 'Feni Highway',
    origin: 'CTG',
    dest: 'DHK',
    lat: 22.8,
    lng: 91.4,
    eta: 175,
    reliability: 0.91,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'CHILLED', total: 8, reserved: 1 }],
  },
  {
    code: 'TK-DHK-KHL-CH1',
    registration: 'DHK-KHL-CH-4412',
    location: 'Dhaka Hub Yard',
    origin: 'DHK',
    dest: 'KHL',
    lat: 23.81,
    lng: 90.41,
    eta: 120,
    reliability: 0.93,
    status: TruckStatus.AVAILABLE,
    zones: [{ zone: 'CHILLED', total: 6, reserved: 0 }],
  },
  {
    code: 'TK-DHK-CTG-URG',
    registration: 'DHK-URG-CH-9001',
    location: 'Bhulta ICD',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.35,
    lng: 91.1,
    eta: 45,
    reliability: 0.95,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'CHILLED', total: 4, reserved: 3 }],
  },
  {
    code: 'TK-DHK-CTG-CH3',
    registration: 'DHK-METRO-KA-7788',
    location: 'Tangail Rest Stop',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.7,
    lng: 90.9,
    eta: 210,
    reliability: 0.82,
    status: TruckStatus.DELAYED,
    zones: [{ zone: 'CHILLED', total: 12, reserved: 4 }],
  },
  {
    code: 'TK-CTG-KHL-CH1',
    registration: 'CTG-KHL-MU-2210',
    location: 'Chattogram Port Gate',
    origin: 'CTG',
    dest: 'KHL',
    lat: 22.4,
    lng: 91.1,
    eta: 140,
    reliability: 0.9,
    status: TruckStatus.AVAILABLE,
    zones: [
      { zone: 'CHILLED', total: 6, reserved: 0 },
      { zone: 'FROZEN', total: 4, reserved: 0 },
    ],
  },
  {
    code: 'TK-DHK-SYL-CH1',
    registration: 'DHK-SYL-CH-5512',
    location: 'Sylhet Logistics Park',
    origin: 'DHK',
    dest: 'SYL',
    lat: 24.2,
    lng: 90.8,
    eta: 150,
    reliability: 0.89,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'CHILLED', total: 4, reserved: 0 }],
  },
  {
    code: 'TK-MAINT-01',
    registration: 'DHK-SVC-MN-0001',
    location: 'Dhaka Service Depot',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.78,
    lng: 90.35,
    eta: 999,
    reliability: 0.7,
    status: TruckStatus.MAINTENANCE,
    zones: [{ zone: 'CHILLED', total: 8, reserved: 0 }],
  },
  {
    code: 'TK-COOL-FAIL-01',
    registration: 'DHK-EMR-CF-0002',
    location: 'Cumilla Lay-by',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.02,
    lng: 91.18,
    eta: 60,
    reliability: 0.6,
    status: TruckStatus.COOLING_FAILURE,
    zones: [{ zone: 'CHILLED', total: 6, reserved: 4 }],
  },
  {
    code: 'TK-FZ-RESCUE-01',
    registration: 'CTG-FZ-RZ-8811',
    location: 'Laksham Interchange',
    origin: 'CTG',
    dest: 'DHK',
    lat: 22.95,
    lng: 91.4,
    eta: 160,
    reliability: 0.88,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'FROZEN', total: 12, reserved: 1 }],
  },
  {
    code: 'TK-CH-RESCUE-02',
    registration: 'DHK-CH-RZ-9933',
    location: 'Ashulia Hub',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.88,
    lng: 90.28,
    eta: 150,
    reliability: 0.94,
    status: TruckStatus.AVAILABLE,
    zones: [{ zone: 'CHILLED', total: 10, reserved: 2 }],
  },
  {
    code: 'TK-KHL-DHK-CH1',
    registration: 'KHL-DHK-CH-1188',
    location: 'Jessore Link Road',
    origin: 'KHL',
    dest: 'DHK',
    lat: 22.9,
    lng: 89.9,
    eta: 130,
    reliability: 0.86,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'CHILLED', total: 6, reserved: 2 }],
  },
  {
    code: 'TK-SYL-DHK-FZ1',
    registration: 'SYL-FZ-4421',
    location: 'Mymensingh Bypass',
    origin: 'SYL',
    dest: 'DHK',
    lat: 24.5,
    lng: 91.2,
    eta: 160,
    reliability: 0.84,
    status: TruckStatus.DELAYED,
    zones: [{ zone: 'FROZEN', total: 6, reserved: 1 }],
  },
  {
    code: 'TK-CTG-DHK-FZ1',
    registration: 'CTG-FZ-7733',
    location: 'Daudkandi',
    origin: 'CTG',
    dest: 'DHK',
    lat: 22.6,
    lng: 91.6,
    eta: 185,
    reliability: 0.87,
    status: TruckStatus.IN_TRANSIT,
    zones: [{ zone: 'FROZEN', total: 8, reserved: 3 }],
  },
  {
    code: 'TK-DHK-CTG-MIX1',
    registration: 'DHK-MIX-6500',
    location: 'Dhaka ICD Tongi',
    origin: 'DHK',
    dest: 'CTG',
    lat: 23.92,
    lng: 90.38,
    eta: 195,
    reliability: 0.9,
    status: TruckStatus.AVAILABLE,
    zones: [
      { zone: 'CHILLED', total: 6, reserved: 1 },
      { zone: 'FROZEN', total: 4, reserved: 0 },
    ],
  },
  {
    code: 'TK-CTG-AVL-01',
    registration: 'CTG-AVL-CH-2200',
    location: 'Chattogram Cold Store',
    origin: 'CTG',
    dest: 'DHK',
    lat: 22.34,
    lng: 91.79,
    eta: 170,
    reliability: 0.92,
    status: TruckStatus.AVAILABLE,
    zones: [{ zone: 'CHILLED', total: 8, reserved: 0 }],
  },
];

async function main() {
  for (const hub of hubs) {
    await prisma.hub.upsert({
      where: { code: hub.code },
      update: { name: hub.name, lat: hub.lat, lng: hub.lng },
      create: hub,
    });
  }

  const hubMap = Object.fromEntries(
    (await prisma.hub.findMany()).map((h) => [h.code, h.id]),
  );

  for (const t of trucks) {
    const truck = await prisma.truck.upsert({
      where: { code: t.code },
      update: {
        registrationNumber: t.registration,
        locationLabel: t.location,
        status: t.status,
        lat: t.lat,
        lng: t.lng,
        etaMinutes: t.eta,
        reliability: t.reliability,
        originHubId: hubMap[t.origin],
        destinationHubId: hubMap[t.dest],
      },
      create: {
        code: t.code,
        registrationNumber: t.registration,
        locationLabel: t.location,
        status: t.status,
        lat: t.lat,
        lng: t.lng,
        etaMinutes: t.eta,
        reliability: t.reliability,
        originHubId: hubMap[t.origin],
        destinationHubId: hubMap[t.dest],
      },
    });

    for (const z of t.zones) {
      await prisma.zoneCapacity.upsert({
        where: { truckId_zone: { truckId: truck.id, zone: z.zone } },
        update: { totalSlots: z.total, reservedSlots: z.reserved },
        create: {
          truckId: truck.id,
          zone: z.zone,
          totalSlots: z.total,
          reservedSlots: z.reserved,
        },
      });
    }
  }

  const urgentTruck = await prisma.truck.findUniqueOrThrow({
    where: { code: 'TK-DHK-CTG-URG' },
  });
  const fzTruck = await prisma.truck.findUniqueOrThrow({
    where: { code: 'TK-DHK-CTG-FZ1' },
  });

  const pharma = await prisma.shipment.upsert({
    where: { externalId: 'SEED-PHARMA-001' },
    update: {},
    create: {
      externalId: 'SEED-PHARMA-001',
      zone: TemperatureZone.CHILLED,
      palletCount: 2,
      cargoType: CargoType.PHARMA,
      spoilageDeadline: new Date(Date.now() + 6 * 60 * 60 * 1000),
      status: ShipmentStatus.BOOKED,
      originHubId: hubMap.DHK,
      destinationHubId: hubMap.CTG,
    },
  });

  const seafood = await prisma.shipment.upsert({
    where: { externalId: 'SEED-SEAFOOD-001' },
    update: {},
    create: {
      externalId: 'SEED-SEAFOOD-001',
      zone: TemperatureZone.FROZEN,
      palletCount: 3,
      cargoType: CargoType.SEAFOOD,
      spoilageDeadline: new Date(Date.now() + 12 * 60 * 60 * 1000),
      status: ShipmentStatus.BOOKED,
      originHubId: hubMap.DHK,
      destinationHubId: hubMap.CTG,
    },
  });

  if (
    !(await prisma.allocation.findFirst({
      where: { shipmentId: pharma.id, role: AllocationRole.ORIGINAL },
    }))
  ) {
    await prisma.allocation.create({
      data: {
        shipmentId: pharma.id,
        truckId: urgentTruck.id,
        zone: TemperatureZone.CHILLED,
        palletCount: 2,
        role: AllocationRole.ORIGINAL,
      },
    });
  }

  if (
    !(await prisma.allocation.findFirst({
      where: { shipmentId: seafood.id, role: AllocationRole.ORIGINAL },
    }))
  ) {
    await prisma.allocation.create({
      data: {
        shipmentId: seafood.id,
        truckId: fzTruck.id,
        zone: TemperatureZone.FROZEN,
        palletCount: 3,
        role: AllocationRole.ORIGINAL,
      },
    });
  }

  console.log('Seed complete', { hubs: hubs.length, trucks: trucks.length });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class FleetService {
  constructor(private readonly prisma: PrismaService) {}

  listHubs() {
    return this.prisma.hub.findMany({ orderBy: { code: 'asc' } });
  }

  async hubCapacity() {
    const hubs = await this.prisma.hub.findMany({
      orderBy: { code: 'asc' },
      include: {
        originTrucks: { include: { zoneCapacities: true } },
      },
    });

    return hubs.map((h) => {
      let chilledFree = 0;
      let chilledTotal = 0;
      let frozenFree = 0;
      let frozenTotal = 0;
      for (const t of h.originTrucks) {
        for (const z of t.zoneCapacities) {
          const free = z.totalSlots - z.reservedSlots;
          if (z.zone === 'CHILLED') {
            chilledFree += free;
            chilledTotal += z.totalSlots;
          } else {
            frozenFree += free;
            frozenTotal += z.totalSlots;
          }
        }
      }
      return {
        id: h.id,
        code: h.code,
        name: h.name,
        lat: h.lat,
        lng: h.lng,
        truckCount: h.originTrucks.length,
        chilled: { free: chilledFree, total: chilledTotal },
        frozen: { free: frozenFree, total: frozenTotal },
      };
    });
  }

  async listTrucks() {
    const trucks = await this.prisma.truck.findMany({
      orderBy: { code: 'asc' },
      include: {
        originHub: true,
        destinationHub: true,
        zoneCapacities: true,
        allocations: {
          where: { releasedAt: null },
          include: { shipment: { select: { externalId: true, status: true } } },
        },
      },
    });

    return trucks.map((t) => {
      const totalSlots = t.zoneCapacities.reduce((s, z) => s + z.totalSlots, 0);
      const reservedSlots = t.zoneCapacities.reduce(
        (s, z) => s + z.reservedSlots,
        0,
      );
      const utilizationPercent =
        totalSlots > 0 ? Math.round((reservedSlots / totalSlots) * 100) : 0;

      return {
        id: t.id,
        code: t.code,
        registrationNumber: t.registrationNumber,
        locationLabel: t.locationLabel,
        status: t.status,
        lat: t.lat,
        lng: t.lng,
        etaMinutes: t.etaMinutes,
        reliability: t.reliability,
        originHub: t.originHub,
        destinationHub: t.destinationHub,
        currentLocation: t.locationLabel,
        destination: t.destinationHub,
        utilizationPercent,
        zones: t.zoneCapacities.map((z) => ({
          zone: z.zone,
          totalSlots: z.totalSlots,
          reservedSlots: z.reservedSlots,
          freeSlots: z.totalSlots - z.reservedSlots,
        })),
        temperatureZonesSupported: t.zoneCapacities.map((z) => z.zone),
        activeAllocations: t.allocations.length,
        cargoUtilization: `${reservedSlots}/${totalSlots} pallets`,
      };
    });
  }

  async getTruck(id: number) {
    const trucks = await this.listTrucks();
    const truck = trucks.find((t) => t.id === id);
    if (!truck) {
      throw new NotFoundException('Truck not found');
    }
    return truck;
  }

  async overview() {
    const trucks = await this.listTrucks();
    const disruptions = await this.prisma.disruption.count({
      where: { status: { in: ['OPEN', 'PLANS_READY'] } },
    });
    const shipments = await this.prisma.shipment.count({
      where: { status: { in: ['BOOKED', 'DISRUPTED', 'IN_RESCUE'] } },
    });

    const byStatus: Record<string, number> = {};
    let chilledFree = 0;
    let frozenFree = 0;
    for (const t of trucks) {
      byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
      for (const z of t.zones) {
        if (z.zone === 'CHILLED') chilledFree += z.freeSlots;
        else frozenFree += z.freeSlots;
      }
    }

    return {
      trucksByStatus: byStatus,
      openDisruptions: disruptions,
      activeShipments: shipments,
      freeCapacity: { chilled: chilledFree, frozen: frozenFree },
    };
  }
}
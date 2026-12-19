import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { FleetService } from './fleet.service.js';

@Controller()
export class FleetController {
  constructor(private readonly fleet: FleetService) {}

  @Get('overview')
  overview() {
    return this.fleet.overview();
  }

  @Get('hubs')
  hubs() {
    return this.fleet.listHubs();
  }

  @Get('hubs/capacity')
  hubCapacity() {
    return this.fleet.hubCapacity();
  }

  @Get('trucks')
  trucks() {
    return this.fleet.listTrucks();
  }

  @Get('trucks/:id')
  truck(@Param('id', ParseIntPipe) id: number) {
    return this.fleet.getTruck(id);
  }
}
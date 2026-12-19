import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.module.js';
import { BookingModule } from './booking/booking.module.js';
import { DisruptionModule } from './disruption/disruption.module.js';
import { FleetModule } from './fleet/fleet.module.js';
import { HealthModule } from './health/health.module.js';
import { IdempotencyModule } from './idempotency/idempotency.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { RescueModule } from './rescue/rescue.module.js';

@Module({
  imports: [
    PrismaModule,
    RealtimeModule,
    IdempotencyModule,
    AuditModule,
    FleetModule,
    BookingModule,
    DisruptionModule,
    RescueModule,
    HealthModule,
  ],
})
export class AppModule {}
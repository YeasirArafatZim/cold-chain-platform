import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { IdempotencyModule } from '../idempotency/idempotency.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { BookingController, ShipmentsController } from './booking.controller.js';
import { BookingService } from './booking.service.js';

@Module({
  imports: [IdempotencyModule, RealtimeModule, AuditModule],
  controllers: [BookingController, ShipmentsController],
  providers: [BookingService],
})
export class BookingModule {}
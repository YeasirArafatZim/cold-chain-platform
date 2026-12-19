import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { IdempotencyModule } from '../idempotency/idempotency.module.js';
import { DisruptionController } from './disruption.controller.js';
import { DisruptionService } from './disruption.service.js';

@Module({
  imports: [IdempotencyModule, AuditModule],
  controllers: [DisruptionController],
  providers: [DisruptionService],
})
export class DisruptionModule {}
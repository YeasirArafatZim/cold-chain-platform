import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { RescueController } from './rescue.controller.js';
import { RescueService } from './rescue.service.js';

@Module({
  imports: [AuditModule],
  controllers: [RescueController],
  providers: [RescueService],
  exports: [RescueService],
})
export class RescueModule {}
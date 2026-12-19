import { Body, Controller, Param, ParseIntPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { RescueService } from './rescue.service.js';

const decisionSchema = z.object({
  actorId: z.string().min(1),
  version: z.number().int().positive(),
  overrideRole: z.enum(['dispatcher', 'manager']).optional(),
});

const rejectSchema = z.object({
  actorId: z.string().min(1),
  version: z.number().int().positive(),
});

@Controller('rescue-plans')
export class RescueController {
  constructor(private readonly rescue: RescueService) {}

  @Post(':id/approve')
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
  ) {
    const parsed = decisionSchema.parse(body);
    return this.rescue.approve(
      id,
      parsed.actorId,
      parsed.version,
      parsed.overrideRole ?? null,
    );
  }

  @Post(':id/reject')
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
  ) {
    const parsed = rejectSchema.parse(body);
    return this.rescue.reject(id, parsed.actorId, parsed.version);
  }
}
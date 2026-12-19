import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { createDisruptionSchema } from './disruption.schemas.js';
import { DisruptionService } from './disruption.service.js';

@Controller('disruptions')
export class DisruptionController {
  constructor(private readonly disruptions: DisruptionService) {}

  @Post()
  async create(
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('Idempotency-Key header is required');
    }
    const parsed = createDisruptionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const result = await this.disruptions.create(
      idempotencyKey.trim(),
      parsed.data,
    );
    res.status(result.status);
    return result.body;
  }

  @Get()
  list() {
    return this.disruptions.list();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.disruptions.get(id);
  }
}
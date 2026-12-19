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
import { createBookingSchema } from './booking.schemas.js';
import { BookingService } from './booking.service.js';

@Controller('bookings')
export class BookingController {
  constructor(private readonly booking: BookingService) {}

  @Post()
  async create(
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('Idempotency-Key header is required');
    }
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const result = await this.booking.createBooking(
      idempotencyKey.trim(),
      parsed.data,
    );
    res.status(result.status);
    return result.body;
  }
}

@Controller('shipments')
export class ShipmentsController {
  constructor(private readonly booking: BookingService) {}

  @Get()
  list() {
    return this.booking.listShipments();
  }

  @Post(':id/release')
  release(@Param('id', ParseIntPipe) id: number) {
    return this.booking.releaseShipment(id);
  }
}
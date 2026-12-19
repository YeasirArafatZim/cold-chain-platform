import { Controller, Get, Query } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('audit')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query('limit') limit?: string) {
    const take = Math.min(Number(limit) || 100, 500);
    return this.prisma.auditEvent.findMany({
      orderBy: { id: 'desc' },
      take,
    });
  }
}
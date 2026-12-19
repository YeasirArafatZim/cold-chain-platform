import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

type Tx = Prisma.TransactionClient;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(
    tx: Tx | PrismaService,
    actor: string,
    action: string,
    entity: string,
    entityId: string,
    payload?: unknown,
  ) {
    await tx.auditEvent.create({
      data: {
        actor,
        action,
        entity,
        entityId,
        payload: payload as Prisma.InputJsonValue | undefined,
      },
    });
  }
}
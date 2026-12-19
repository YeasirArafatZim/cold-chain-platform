import {
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { IdempotencyStatus } from '@prisma/client';

type Tx = Prisma.TransactionClient;

type IdempotencyRow = {
  key: string;
  request_hash: string;
  status: IdempotencyStatus;
  http_status: number | null;
  response_body: unknown;
};

export type IdempotencyClaimResult =
  | { action: 'proceed' }
  | { action: 'replay'; httpStatus: number; body: unknown };

@Injectable()
export class IdempotencyService {
  async claim(
    tx: Tx,
    key: string,
    requestHash: string,
  ): Promise<IdempotencyClaimResult> {
    await tx.$executeRaw`
      INSERT INTO idempotency_record (key, request_hash, status, updated_at)
      VALUES (${key}, ${requestHash}, 'PROCESSING', NOW())
      ON CONFLICT (key) DO NOTHING
    `;

    const rows = await tx.$queryRaw<IdempotencyRow[]>`
      SELECT key, request_hash, status, http_status, response_body
      FROM idempotency_record
      WHERE key = ${key}
      FOR UPDATE
    `;
    const row = rows[0];
    if (!row) {
      throw new Error('Idempotency row missing after claim');
    }

    if (row.request_hash !== requestHash) {
      throw new UnprocessableEntityException(
        'Idempotency key reused with different payload',
      );
    }

    if (row.status === IdempotencyStatus.COMPLETED) {
      return {
        action: 'replay',
        httpStatus: row.http_status ?? 200,
        body: row.response_body,
      };
    }

    return { action: 'proceed' };
  }

  async complete(
    tx: Tx,
    key: string,
    httpStatus: number,
    body: unknown,
  ): Promise<void> {
    await tx.idempotencyRecord.update({
      where: { key },
      data: {
        status: IdempotencyStatus.COMPLETED,
        httpStatus,
        responseBody: body as Prisma.InputJsonValue,
      },
    });
  }
}
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({ cors: { origin: true } })
export class RealtimeGateway {
  @WebSocketServer()
  server!: Server;

  emitFleetUpdated() {
    this.server?.emit('fleet.updated', { at: new Date().toISOString() });
  }

  emitBookingUpdated() {
    this.server?.emit('booking.updated', { at: new Date().toISOString() });
  }

  emitDisruptionUpdated(payload?: unknown) {
    this.server?.emit('disruption.updated', payload ?? { at: new Date().toISOString() });
  }

  emitRescueUpdated(payload?: unknown) {
    this.server?.emit('rescue.updated', payload ?? { at: new Date().toISOString() });
  }
}
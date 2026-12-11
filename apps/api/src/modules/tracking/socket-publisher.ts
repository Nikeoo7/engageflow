import { randomUUID } from 'node:crypto';
import type { Server } from 'socket.io';
import { agentRoom } from './agent.gateway.js';
import type { TrackingPublisher } from './tracking.service.js';

function envelope<T>(type: string, payload: T) {
  return { id: randomUUID(), type, sentAt: new Date().toISOString(), payload };
}

/**
 * Sends tracking changes to every dashboard watching that workspace, and to nobody else.
 * The shape matches `visitorUpdatedEventSchema` and `visitorLeftEventSchema` in contracts.
 */
export function createSocketPublisher(io: Server): TrackingPublisher {
  const agents = io.of('/agent');
  return {
    visitorUpdated(workspaceId, visitor) {
      agents
        .to(agentRoom(workspaceId))
        .emit('visitor.updated', envelope('visitor.updated', visitor));
    },
    visitorLeft(workspaceId, sessionId) {
      agents
        .to(agentRoom(workspaceId))
        .emit('visitor.left', envelope('visitor.left', { sessionId }));
    },
  };
}

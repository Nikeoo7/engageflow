import { agentHandshakeSchema } from '@engageflow/contracts';
import type { Server, Socket } from 'socket.io';
import type { Logger } from '../../logger.js';
import { AppError } from '../../shared/errors.js';
import type { TokenService } from '../auth/token-service.js';
import type { WorkspaceService } from '../workspaces/workspace.service.js';

export interface AgentContext {
  userId: string;
  workspaceId: string;
}

/** All dashboards watching one workspace share this room. */
export function agentRoom(workspaceId: string): string {
  return `workspace:${workspaceId}`;
}

/**
 * Same checks as the REST API: a valid access token, then membership of the workspace.
 * A non-member gets "not found", exactly like REST, so outsiders cannot probe for workspaces.
 */
async function authenticate(
  socket: Socket,
  tokens: TokenService,
  workspaces: WorkspaceService,
): Promise<AgentContext> {
  const handshake = agentHandshakeSchema.safeParse(socket.handshake.auth);
  if (!handshake.success) throw new AppError('VALIDATION_ERROR', 'Invalid handshake');

  const userId = await tokens.verifyAccessToken(handshake.data.accessToken);
  const role = await workspaces.getMembershipRole(userId, handshake.data.workspaceId);
  if (!role) throw new AppError('NOT_FOUND', 'Workspace not found');

  return { userId, workspaceId: handshake.data.workspaceId };
}

function toHandshakeError(err: unknown, logger: Logger): Error {
  if (err instanceof AppError) {
    return Object.assign(new Error(err.message), { data: { code: err.code } });
  }
  logger.error({ err }, 'Agent handshake failed');
  return Object.assign(new Error('Something went wrong'), { data: { code: 'INTERNAL_ERROR' } });
}

/**
 * The dashboard's door into the server: namespace `/agent`. Dashboards only listen: they
 * join their workspace's room and receive what the publisher sends there.
 * Any member (AGENT and up) may watch visitors.
 */
export function registerAgentNamespace(
  io: Server,
  deps: { tokens: TokenService; workspaces: WorkspaceService; logger: Logger },
): void {
  const agents = io.of('/agent');

  agents.use((socket, next) => {
    authenticate(socket, deps.tokens, deps.workspaces).then(
      (ctx) => {
        socket.data.agent = ctx;
        next();
      },
      (err: unknown) => next(toHandshakeError(err, deps.logger)),
    );
  });

  agents.on('connection', (socket) => {
    const ctx = socket.data.agent as AgentContext;
    void socket.join(agentRoom(ctx.workspaceId));
  });
}

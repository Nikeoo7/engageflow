import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';

/**
 * Creates the Socket.IO server on top of the HTTP server.
 *
 * - CORS is open because widgets run on customers' websites, which we cannot list. This is
 *   safe: sockets carry no cookies, and every namespace authenticates the handshake itself
 *   (a workspace public key for visitors, an access token for the dashboard).
 * - Messages are capped at 16 KB, far above any real tracking event.
 */
export function createSocketServer(httpServer: HttpServer): Server {
  return new Server(httpServer, {
    cors: { origin: '*' },
    maxHttpBufferSize: 16 * 1024,
    serveClient: false,
  });
}
